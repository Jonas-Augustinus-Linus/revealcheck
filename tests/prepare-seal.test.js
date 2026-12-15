import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {build, creator, inspect, paths, simulation, verifyBundle} from '../scripts/prepare-seal.mjs'

function fixture(t) {
  const base=mkdtempSync(join(tmpdir(),'seal review '))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const dir=join(base,'signer')
  return {dir,first:build(dir),base}
}

test('signer ZIP is reproducible and excludes tests, local simulation, wallet and app files',t=>{
  const {dir,first,base}=fixture(t)
  assert.equal(first.sha256,build(join(base,'second')).sha256)
  assert.throws(()=>build(dir),/EEXIST/)
  for(const [name,bytes] of verifyBundle(dir)){
    assert.doesNotMatch(name,/test|simulation|wallet|\.env|\.html/)
    if(/^(gnoland|onyx)/.test(name)){
      assert.deepEqual(bytes,readFileSync(new URL('../'+name.split('/').slice(1).join('/'),import.meta.url)))
    }
  }
  writeFileSync(join(dir,'gnoland-1','seal','demo.gno'),'package demo')
  assert.throws(()=>verifyBundle(dir),/Unreviewed/)
})

function mock(dir,{chain='onyx-1',vote='live',seal='absent',lib='live',wrongCreator=false,conflict=false,drift=false}={}) {
  return async (url,opts)=>{
    assert.equal(opts.method,'GET')
    const u=new URL(url)
    let result
    if(u.pathname==='/status'){
      result={node_info:{network:chain},sync_info:{catching_up:false,
        latest_block_height:'900',latest_block_time:new Date().toISOString()}}
    } else {
      assert.equal(u.pathname,'/abci_query')
      const route=JSON.parse(u.searchParams.get('path'))
      const key=Buffer.from(u.searchParams.get('data').slice(2),'hex').toString()
      let bytes
      if(route==='vm/qpkgmeta_json'){
        const status=key===paths.realm?vote:key===paths.seal?(conflict && u.hostname==='onyx.rpc.onbloc.xyz'?'inert':seal):lib
        const meta={path:key,status}
        if(status!=='absent'){
          meta.creator=wrongCreator?'other':creator
          if(key!==paths.grc20)meta.height=800
          if(status==='inert')meta.pending=true
        }
        bytes=Buffer.from(JSON.stringify(meta))
      } else {
        assert.equal(route,'vm/qfile')
        assert.ok(key.startsWith(paths.realm))
        const name=key.slice(paths.realm.length+1)
        bytes=name?readFileSync(join(dir,chain,'realm',name)):Buffer.from('ballot.gno\ngnomod.toml\nrender.gno')
        if(name==='gnomod.toml')bytes=Buffer.concat([bytes,Buffer.from('\n[addpkg]\n')])
        if(name==='ballot.gno' && drift)bytes=Buffer.from('different source')
      }
      result={response:{Height:'0',ResponseBase:{Data:bytes.toString('base64')}}}
    }
    return {ok:true,json:async()=>({result})}
  }
}

test('public preflight pins chain, authority and live source before printing only the allowed simulation',async t=>{
  const {dir}=fixture(t)
  const onyx=await inspect(dir,'onyx-1',mock(dir))
  const line=simulation(onyx,'seal')
  assert.match(line,/^gnokey maketx addpkg -simulate only -chainid onyx-1 /)
  assert.ok(line.includes('-pkgdir ./onyx-1/seal') && line.endsWith(creator))
  assert.ok(readFileSync(join(dir,'DEPLOY-SEAL.md'),'utf8').includes(line))
  assert.throws(()=>simulation(onyx,'realm'),/Already submitted/)
  const main=await inspect(dir,'gnoland-1',mock(dir,{chain:'gnoland-1',vote:'absent'}))
  assert.match(simulation(main,'realm'),/-chainid gnoland-1 -remote https:\/\/rpc.gno.land:443 /)
  assert.throws(()=>simulation(main,'seal'),/must both be live/)
  for(const options of [{vote:'inert'},{lib:'absent'},{seal:'inert'}]){
    const r=await inspect(dir,'onyx-1',mock(dir,options))
    assert.throws(()=>simulation(r,'seal'))
  }
  for(const options of [{chain:'gnoland-1'},{wrongCreator:true},{conflict:true},{drift:true}])
    await assert.rejects(inspect(dir,'onyx-1',mock(dir,options)))
  await assert.rejects(inspect(dir,'other',mock(dir)),/Unknown network/)
  appendFileSync(join(dir,'onyx-1','seal','seal.gno'),'\n')
  await assert.rejects(inspect(dir,'onyx-1',mock(dir)),/checksum mismatch/)
})
