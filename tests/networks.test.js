import {test} from 'node:test'
import assert from 'node:assert/strict'
import {REALM, canonical, compare, inspect, prepare, sha} from '../docs/core.js'
import {deployment, lookup, packageStatus} from '../docs/network.js'
import {voter} from '../docs/samples.js'

const main='gnoland-1', testnet='onyx-1'
const mainRPC='https://rpc.gno.land'
const onyxRPC=['https://onyx.rpc.onbloc.xyz','https://rpc.onyx.testnets.gno.land']
const absent={path:REALM,status:'absent'}
const enabled={path:REALM,status:'live',height:1234}
const hash='b'.repeat(64)
const record=(chain,digest=hash)=>['rc1',chain,'1',voter,'1',digest,'false','voting','2227564'].join('|')

function mock(primary={},secondary=primary) {
  const requests=[]
  const read=async url=>{
    const {origin,pathname,searchParams}=new URL(url)
    const opts=origin===onyxRPC[1]?secondary:primary
    const chain=opts.chain??(origin===mainRPC?main:testnet)
    requests.push({origin,pathname,query:Object.fromEntries(searchParams)})
    if (opts.offline) throw Error('offline')
    if (pathname==='/status') return {ok:true,json:async()=>({result:{
      node_info:{network:chain},sync_info:{catching_up:false,latest_block_height:opts.height??'2227564',
        latest_block_time:new Date(Date.now()-(opts.age??0)).toISOString()}
    }})}
    const meta=searchParams.get('path')==='"vm/qpkgmeta_json"'
    const body=meta?JSON.stringify(opts.meta??absent):opts.proof??record(chain)
    const response={Height:opts.outer??'0',ResponseBase:{Error:null,Data:btoa(body)}}
    return {ok:true,json:async()=>({result:{response}})}
  }
  return {requests,read}
}

test('mainnet metadata distinguishes absent, awaiting activation and live', async()=>{
  const {read,requests}=mock()
  assert.deepEqual(await deployment(read,main),{status:'absent'})
  assert.deepEqual(requests,[
    {origin:mainRPC,pathname:'/status',query:{}},
    {origin:mainRPC,pathname:'/abci_query',query:{
      path:'"vm/qpkgmeta_json"',data:'0x'+Buffer.from(REALM).toString('hex'),height:'2227564'
    }}
  ])
  await assert.rejects(packageStatus(read,main))
  for (const status of ['inert','live']) {
    const rpc=mock({meta:{...enabled,status}}).read
    const state={pending:status==='inert',height:enabled.height}
    assert.deepEqual(await deployment(rpc,main),{...state,status})
    assert.deepEqual(await packageStatus(rpc,main),state)
  }
})

test('unsupported network cannot issue requests and a wrong or stale node receives no address', async()=>{
  const {read,requests}=mock()
  for (const chain of ['',null,'dev','__proto__',mainRPC,[main]]) {
    await assert.rejects(lookup(1,voter,read,chain))
    await assert.rejects(deployment(read,chain))
  }
  assert.deepEqual(requests,[])
  for (const opts of [{chain:testnet},{age:90000},{height:true},{height:'2e6'}]) {
    const rpc=mock(opts)
    await assert.rejects(lookup(1,voter,rpc.read,main))
    await assert.rejects(deployment(rpc.read,main))
    assert.ok(rpc.requests.every(r=>r.origin===mainRPC && r.pathname==='/status'))
  }
})

test('a mainnet lookup binds the opening to gnoland-1 and never contacts Onyx',async()=>{
  const ballot=await prepare(main,1,voter,'yes')
  // Independent vector shared with the Gno realm tests.
  const vector={...ballot,poll:17,choice:'no',salt:'1'.padStart(64,'0')}
  assert.equal(await sha(canonical(vector)),'cdad2db355d6de294a051954fb267bb9840674248ec2c36c62746e37f081cf5d')
  const other={...ballot,chain:testnet}
  other.hash=await sha(canonical(other))
  assert.notEqual(ballot.hash,other.hash)
  const {read,requests}=mock({proof:record(main,ballot.hash)})
  const result=await lookup(1,voter,read,main)
  assert.equal(result.context.chain,main)
  assert.equal(result.providers,1)
  assert.equal(compare(await inspect(JSON.stringify(ballot)),result),'match')
  assert.equal(compare(await inspect(JSON.stringify(other)),result),'other')
  assert.deepEqual(requests.map(r=>r.origin),[mainRPC,mainRPC])
  assert.equal(requests[1].query.data,'0x'+Buffer.from(REALM+':proof/1/'+voter).toString('hex'))
  for (const opts of [{proof:record(testnet)},{proof:record(main).replace('|1|','|2|')},
    {proof:record(main).replace('2227564','2227500')},{outer:'2227500'}]) {
    await assert.rejects(lookup(1,voter,mock(opts).read,main))
  }
})

test('explicit missing poll prevents a verdict while one unavailable node is tolerated',async()=>{
  const missing={proof:'missing'}, outage={offline:true}
  for (const pair of [[missing,{}],[{},missing],[missing,missing],[missing,outage]]) {
    await assert.rejects(lookup(1,voter,mock(...pair).read))
  }
  const {read,requests}=mock(outage,{})
  assert.equal((await lookup(1,voter,read)).providers,1)
  assert.deepEqual([...new Set(requests.map(r=>r.origin))],onyxRPC)
})

test('an absent package conflicts with a live package and invalid metadata cannot confirm absence',async()=>{
  assert.deepEqual(await deployment(mock().read),{status:'absent'})
  await assert.rejects(deployment(mock({},{meta:enabled}).read))
  await assert.rejects(deployment(mock({meta:enabled},{}).read))
  for(const meta of [{...absent,path:REALM+'2'},{...absent,pending:true},{...absent,height:10}]) {
    await assert.rejects(deployment(mock({meta}).read,main))
  }
})
