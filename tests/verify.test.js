import {test} from 'node:test'
import assert from 'node:assert/strict'
import {FORMAT, REALM, canonical, inspect, sha, compare, prepare, parseProof} from '../docs/core.js'
import {lookup,packageStatus} from '../docs/network.js'
import {voter} from '../docs/samples.js'

const context={chain:'onyx-1',realm:REALM,voter,poll:1}
const first={format:FORMAT,...context,choice:'yes',salt:'1'.padStart(64,'0'),hash:'72ff622d408417bf7d453928b5529b48cac968d5674da72136e099d4807c6b19'}
const file=await inspect(JSON.stringify(first))

test('independent Gno test vector',async()=>{
  assert.equal(await sha(canonical(first)),first.hash)
  assert.equal(compare(file,first),'match')
  assert.deepEqual(Object.keys(file).sort(),['context','format','hash','intact'])
})
test('changing the salt or vote breaks the saved hash',async()=>{
  for(const patch of [{salt:'f'.repeat(64)},{choice:'no'},{poll:2},{chain:'dev'}]){
    assert.equal(compare(await inspect(JSON.stringify({...first,...patch})),first),'corrupt')
  }
})
test('cancel, replace, missing reference and cross-poll isolation',async()=>{
  const b=await prepare('onyx-1',1,voter,'no')
  const second=await inspect(JSON.stringify(b))
  assert.equal(compare(second,first),'different')
  assert.equal(compare(second,b),'match')
  assert.equal(compare(file,b),'different')
  assert.equal(compare(file,null),'unknown')
  assert.equal(compare(file,{...first,context:{...context,poll:2}}),'other')
  assert.equal(compare(file,{hash:''}),'unknown')
  assert.equal(compare(null,first),'invalid')
  assert.notEqual((await prepare('onyx-1',1,voter,'no')).salt,b.salt)
})
test('reject malformed records, unsupported domains and excess content',async()=>{
  for(const bad of ['null','[]','{','x'.repeat(65537), ...[{poll:-1},{voter:'x'},{realm:'other'},{choice:'abstain'},{salt:'hello'}].map(p=>JSON.stringify({...first,...p}))]){
    await assert.rejects(inspect(bad))
  }
})
test('Chapter v1 named candidate and CRLF',async()=>{
  const input=['chapter/v1','studio','4',voter,voter,'public-test-only']
  const hash=await sha(input.join('|'))
  const txt=['Chapter sealed vote. Keep this file private until you open your vote.','organisation: studio','election: 4','voter: '+voter,'candidate: Artist ('+voter+')','salt: public-test-only','sealed hash: '+hash].join('\r\n')
  assert.equal(compare(await inspect(txt),{hash}),'match')
  assert.equal(compare(await inspect(txt.replace('studio','another')),{hash}),'corrupt')
  assert.equal(compare(await inspect(txt),{hash,context}),'other')
})
test('single Hushbid receipt',async()=>{
  const h={lot:'1',bid:'60000000',salt:'00ff',bidder:'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5',hash:'0004523f329414ace851d419530256cd0ffa758b4fe88d8624792dd542ce748d'}
  assert.equal(compare(await inspect(JSON.stringify(h)),h),'match')
  await assert.rejects(inspect(JSON.stringify({...h,lot:'1|2'})))
})
const proof=['rc1','onyx-1','1',voter,'1',first.hash,'false','voting','233'].join('|')
test('reject wrong network, voter, phase and broken proof',()=>{
  assert.equal(parseProof(proof,context).height,233)
  for(const x of [proof.replace('onyx-1','dev'),proof.replace(voter,'abc'),proof.replace('false','true'), proof+'|x','missing']){
    assert.throws(()=>parseProof(x,context))
  }
})
const reply=data=>({ok:true,json:async()=>({result:{response:{ResponseBase:{Data:btoa(data)}}}})})
const rpc=(opts={})=>async url=>{
  if(opts.down && url.includes('onbloc'))throw Error('offline')
  if(url.endsWith('/status'))return {ok:true,json:async()=>({result:{node_info:{network:'onyx-1'},sync_info:{latest_block_height:'233',latest_block_time:new Date(Date.now()-(opts.age||0)).toISOString(),catching_up:false}}})}
  const key=Buffer.from(url.split('0x')[1],'hex').toString()
  assert.equal(key,REALM+':proof/1/'+voter)
  if(opts.conflict && url.includes('onbloc'))return reply(proof.replace(first.hash,'b'.repeat(64)))
  return reply(opts.value||proof)
}
test('fresh records, one provider unavailable, both stale and conflicting records',async()=>{
  assert.equal((await lookup(1,voter,rpc())).providers,2)
  assert.equal((await lookup(1,voter,rpc({down:true}))).providers,1)
  await assert.rejects(lookup(1,voter,rpc({age:99999})))
  await assert.rejects(lookup(1,voter,rpc({conflict:true})))
  await assert.rejects(lookup(1,voter,rpc({value:proof.replace('233','220')})))
  await assert.rejects(lookup(1,'bad',rpc()))
})
const active={path:REALM,status:'live',height:1800764}
const parked={...active,status:'inert',pending:true}
const registry=(one={},two=one,requests=[])=>async (url,init)=>{
  const {origin,pathname,searchParams}=new URL(url)
  requests.push({origin,pathname,searchParams,init})
  const opts=origin.includes('onbloc')?one:two
  if(opts.down)throw Error('offline')
  if(pathname==='/status')return {ok:true,json:async()=>({result:{
    node_info:{network:opts.chain||'onyx-1'},
    sync_info:{latest_block_height:'1801437',latest_block_time:new Date(Date.now()-(opts.age||0)).toISOString(),catching_up:!!opts.syncing}
  }})}
  const ResponseBase={Data:btoa(JSON.stringify(opts.meta||active)),Error:opts.error||null}
  return {ok:!opts.httpError,json:async()=>({error:opts.rpcError,result:{response:{ResponseBase,Height:opts.height||'0'}}})}
}
test('activation uses only the public realm path at a fresh Onyx height',async()=>{
  const requests=[]
  assert.deepEqual(await packageStatus(registry({},{},requests)),{pending:false,height:active.height})
  assert.equal(requests.length,4)
  for(const {pathname,searchParams,init} of requests) {
    assert.equal(init.credentials,'omit')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.cache,'no-store')
    assert.equal(init.redirect,'error')
    assert.deepEqual([...searchParams],pathname==='/status'?[]:[
      ['path','"vm/qpkgmeta_json"'],['data','0x'+Buffer.from(REALM).toString('hex')],['height','1801437']
    ])
  }
})
test('inert packages and live packages with parked replacements remain pending',async()=>{
  for(const meta of [parked,{...active,pending:true}]) {
    assert.deepEqual(await packageStatus(registry({meta},{down:true})),{pending:true,height:active.height})
  }
})
test('activation ignores unavailable providers and rejects stale, unsynced or invalid replies',async()=>{
  for(const opts of [{age:90000},{age:-30000},{syncing:true},{chain:'dev'},{down:true},{height:'1800000'},
    {httpError:true},{rpcError:{code:-1}},{error:{message:'query failed'}},{meta:{}},
    {meta:{...active,path:REALM+'2'}},{meta:{...active,height:1802000}},{meta:{...active,pending:'false'}}]) {
    await assert.rejects(packageStatus(registry(opts)))
    assert.ok((await packageStatus(registry(opts,{meta:parked}))).pending)
  }
})
test('conflicting fresh package records or an absent path cannot confirm activation',async()=>{
  const absent={path:REALM,status:'absent'}
  await assert.rejects(packageStatus(registry({meta:absent})))
  for(const meta of [parked,absent,{...active,pending:true},{...active,height:1800765}]) {
    await assert.rejects(packageStatus(registry({},{meta})))
    await assert.rejects(packageStatus(registry({meta},{})))
  }
})

test('recorded gnodev replacement and one-time reveal',async()=>{
  const {readFileSync}=await import('node:fs')
  const read=name=>readFileSync(new URL('../examples/gnodev/'+name,import.meta.url),'utf8')
  const records=read('receipts.txt').trim().split('\n').map(row=>parseProof(row,{...context,chain:'dev'}))
  const [a,b]=await Promise.all(['A','B'].map(letter=>inspect(read('vote-'+letter+'.json'))))
  assert.equal(compare(a,records[0]),'match')
  assert.equal(compare(a,records[1]),'different')
  assert.equal(compare(b,records[1]),'match')
  assert.ok(!records[1].opened && records[2].opened)
  assert.equal(records[1].hash,records[2].hash)
})
