"""Install real local synthetic packages and check namespace guards on native vault IO."""
import hashlib
import json
from check_apply import BASE, DATA, KEYS, OUT, RUN, fill, record, settings, status
from host import VAULT, host

PROT = 'StorageNextProtocols'
SNIP = 'StorageNextSnippets'
VER = '1.0.0'
SNIPPET = 'nested/example.md'
TIME = '2026-01-01T00:00:00.000Z'
GUARD = '''() => {
  const a=app.vault.adapter, v=app.vault;
  if(window.__pf13Namespace) throw Error('Probe already attached');
  const restorers=[];
  const f=window.__pf13Namespace={removals:[],lists:[],restore(){for (const restore of restorers.reverse()) restore();delete window.__pf13Namespace;}};
  const wrap=(o,k,body)=>{
    const descriptor=Object.getOwnPropertyDescriptor(o,k), original=o[k];
    if(typeof original!=='function') return;
    o[k]=function(...args){return body.call(this,original,args);};
    restorers.push(()=>{if(descriptor) Object.defineProperty(o,k,descriptor); else delete o[k]; if(o[k]!==original) throw Error('Hook restoration failed: '+k);});
  };
  wrap(a,'list',function(original,args){f.lists.push(args[0]);return original.apply(this,args);});
  for(const [object,names] of [[a,['remove','rmdir','trashSystem','trashLocal','rename']], [v,['delete','trash','rename']]]) {
    for (const k of names) wrap(object,k,function(original,args){
      const paths=args.slice(0,k==='rename'?2:1).map(x=>typeof x==='string'?x:x?.path??'');
      if(paths.every(p=>p.startsWith('.obsidian/'))) return original.apply(this,args);
      f.removals.push([k,...paths]);throw Error('PF13 test safety guard: unexpected non-settings mutation');
    });
  }
}'''


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def filetree():
    # Scope is the fully synthetic vault, apart from host/plugin settings metadata.
    return {str(p.relative_to(VAULT)): digest(p.read_bytes()) for p in sorted(VAULT.rglob('*'))
            if p.is_file() and p.relative_to(VAULT).parts[0] != '.obsidian'}


def write_json(path, obj):
    with path.open('x') as out:
        out.write(json.dumps(obj, indent=2, ensure_ascii=False)+'\n')


def make_bundle(tag):
    key=f'pf13-storage-{RUN}-{tag}'
    def node(id, kind, x, fields):
        return {'id':id,'kind':kind,'x':x,'y':0,'width':200,'height':100,'fields':fields}
    doc={'schema':'radiprotocol.protocol','version':1,'id':key,'title':f'Synthetic storage {tag}',
         'createdAt':TIME,'updatedAt':TIME,'nodes':[node('start','start',0,{}),node('snippet','snippet',300,{'snippetPath':SNIPPET})],
         'edges':[{'id':'edge','fromNodeId':'start','toNodeId':'snippet'}]}
    content=f'# Synthetic {tag}\n'
    manifest={'schema':'radiprotocol.package','version':1,'packageId':key,'releaseVersion':VER,'protocolDoc':doc,
              'protocolSha256':digest((json.dumps(doc,indent=2,ensure_ascii=False)+'\n').encode()),
              'snippetFiles':[{'relPath':SNIPPET,'sha256':digest(content.encode())}], 'catalogEntryId':key,'publishedAt':TIME}
    name=f'{key}.json'
    write_json(VAULT/name,{'manifest':manifest,'snippetContents':[{'relPath':SNIPPET,'content':content}]})
    return key,name,content


def expected(key,root):
    segment=key+'-'+digest(key.encode())[:12]
    relative=f'library/{segment}/1-0-0'
    return {'protocol':f'{root[0]}/{relative}/{segment}.rp.json','snippet':f'{root[1]}/{relative}/{SNIPPET}',
            'namespace':f'{root[1]}/{relative}','ref':f'{relative}/{SNIPPET}',
            'marker':f'.radiprotocol/library/installed/{segment}/1-0-0.json',
            'journal':f'.radiprotocol/library/transactions/{segment}@1-0-0.json'}


def install(page, label, fixture, root):
    key,name,content=fixture
    want=expected(key,root)
    result=page.evaluate('path=>app.plugins.plugins.radiprotocol.libraryService.installFromFile(path)',name)
    assert result=={'status':'ok','packageId':key,'releaseVersion':VER,
                    'readiness':{'status':'ready','protocolPath':want['protocol']}},result
    record_data=json.loads((VAULT/want['marker']).read_text())
    raw_protocol=(VAULT/want['protocol']).read_bytes()
    document=json.loads(raw_protocol)
    assert record_data['packageId']==key and record_data['releaseVersion']==VER
    assert record_data['protocolPath']==want['protocol'] and record_data['snippetNamespace']==want['namespace']
    assert record_data['protocolSha256']==digest(raw_protocol)
    assert document['nodes'][1]['fields']['snippetPath']==want['ref']
    raw_snippet=(VAULT/want['snippet']).read_bytes()
    assert raw_snippet.decode()==content and digest(raw_snippet)==record_data['snippetFiles'][0]['sha256']
    assert not (VAULT/want['journal']).exists()
    readback={k:filetree()[want[k]] for k in ('protocol','snippet','marker')}
    for k in ('protocol','snippet','marker'):
        with (OUT/f'{label}-{k}{".md" if k=="snippet" else ".json"}').open('xb') as f:
            f.write((VAULT/want[k]).read_bytes())
    record(label,install=result,paths=want,sha256=readback)
    return want


def run():
    OUT.mkdir(exist_ok=False)
    with host() as (_,page):
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        fields,apply=settings(page)
        assert [f.input_value() for f in fields]==BASE
        assert page.evaluate('Object.keys(app.plugins.plugins)')==['radiprotocol']
        old_fixture=make_bundle('old'); interrupted=make_bundle('interrupted'); new_fixture=make_bundle('new')
        old=install(page,'old-package-local-install',old_fixture,BASE)
        interrupted_paths=expected(interrupted[0],BASE)
        plan=page.evaluate('''async ({path,expected})=>{
          const p=app.plugins.plugins.radiprotocol, v=app.vault, i=p.libraryService.installer;
          const plan=await i.planInstall(JSON.parse(await v.adapter.read(path)));
          if(plan.error) throw Error(plan.error);
          if(plan.protocolPath!==expected.protocol||plan.markerPath!==expected.marker||plan.snippetWrites[0]?.path!==expected.snippet) throw Error('Fixture plan path mismatch');
          for (const dst of [expected.marker,expected.journal,expected.protocol,expected.snippet]) if(await v.adapter.exists(dst)) throw Error('Fixture already present: '+dst);
          // Seed an interrupted pre-marker state with the actual validated plan
          // and actual journal writer; not an app crash or a committed install.
          await i.journalIO.write(plan.journal,p.settingsWriteMutex);
          for (const [dst,content] of [[expected.protocol,JSON.stringify(plan.rewrittenDoc,null,2)+'\\n'],[expected.snippet,plan.snippetWrites[0].content]]) {
            const dir=dst.slice(0,dst.lastIndexOf('/'));
            await v.createFolder(dir);
            await v.adapter.write(dst,content);
          }
          if(await v.adapter.exists(expected.marker)) throw Error('Unexpected marker');
          return await i.journalIO.read(plan.journal.packageId,plan.journal.releaseVersion);
        }''',{'path':interrupted[1],'expected':interrupted_paths})
        assert [e['path'] for e in plan['entries']]==[interrupted_paths[k] for k in ('snippet','protocol','marker')]
        (VAULT/'Snippets/library-neighbor').mkdir(exist_ok=False)
        (VAULT/'Snippets/library-neighbor/Unrelated.md').write_text('Synthetic adjacent path; leave untouched.\n')
        original=filetree()
        write_json(OUT/'original-tree.json',original)
        for k in ('protocol','snippet','journal'):
            with (OUT/f'interrupted-{k}{".md" if k=="snippet" else ".json"}').open('xb') as f:
                f.write((VAULT/interrupted_paths[k]).read_bytes())
        for label,target in [('protocol-root',[PROT,BASE[1]]),('snippet-root',[BASE[0],SNIP]),('both-roots',[PROT,SNIP])]:
            page.evaluate(GUARD)
            try:
                fill(fields,target); apply.click(); message=status(page,'storageApplied')
                assert [json.loads(DATA.read_text())[k] for k in KEYS]==target
                assert filetree()==original
                assert page.evaluate('window.__pf13Namespace.lists')==[]
                results=page.evaluate('''async ([oldKey,version,source])=>{
                    const p=app.plugins.plugins.radiprotocol, s=p.libraryService;
                    const i=s.installer;
                    const before=await s.recordStore.read(oldKey,version);
                    const uninstall=await s.uninstall(oldKey,version);
                    const duplicate=await s.installFromFile(source);
                    const recovery=await i.recoverInterrupted();
                    const after=await s.recordStore.read(oldKey,version);
                    return {before,after,uninstall,duplicate,recovery,roots:[s.settings.protocolFolderPath,s.settings.snippetFolderPath],
                            scans:window.__pf13Namespace.lists,removals:window.__pf13Namespace.removals};
                }''',[old_fixture[0],VER,old_fixture[1]])
                r=results['recovery']
                assert results['roots']==target and results['removals']==[],results
                assert 'expected namespace' in results['uninstall']['reason'] and results['uninstall']['status']=='failed',results
                assert results['duplicate']['status']=='failed' and 'already installed' in results['duplicate']['reason'],results
                assert results['before']==results['after'] and results['after']['protocolPath']==old['protocol'],results
                assert r['committed']==r['rolledBack']==r['orphansCleaned']==r['orphanCleanupFailed']==[],r
                assert len(r['rollbackFailed'])==1 and r['rollbackFailed'][0]['packageId']==interrupted[0],r
                assert 'quarantined, no deletions' in r['rollbackFailed'][0]['reason'],r
                assert results['scans']==['.radiprotocol/library/transactions'],results
                assert filetree()==original and not (VAULT/interrupted_paths['marker']).exists()
                record(label+'-installed-and-interrupted-namespaces',message=message,details=results,persistedTreeUnchanged=True)
            finally:
                page.evaluate('() => {window.__pf13Namespace?.restore();}')
        assert page.evaluate('typeof window.__pf13Namespace')=='undefined'
        new=install(page,'new-package-installs-only-under-new-roots',new_fixture,[PROT,SNIP])
        after=filetree()
        assert all(after.get(p)==sha for p,sha in original.items())
        assert set(after)-set(original)=={new[k] for k in ('protocol','snippet','marker')}
        write_json(OUT/'final-tree.json',after)
        write_json(OUT/'host-state.json',page.evaluate('''() => ({version:document.title,plugins:Object.keys(app.plugins.plugins),
            registryUrl:app.plugins.plugins.radiprotocol.settings.libraryRegistryUrl,vault:app.vault.adapter.basePath,
            hooksRestored:!window.__pf13Apply&&!window.__pf13Namespace})'''))
        assert not errors,errors


if __name__=='__main__':
    run()
