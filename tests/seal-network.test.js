import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {REALM} from '../docs/core.js'
import {voter as owner} from '../docs/samples.js'
import {SEAL_REALM} from '../docs/seal-core.js'
import {readPoll, readReceipt} from '../docs/seal-network.js'

const id='ab'.repeat(16), hash='de'.repeat(32), payee='g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5'
const chain='onyx-1', main='gnoland-1'
function receipt(network=chain) {
  const terms=[network,SEAL_REALM,REALM,owner,id,owner,hash,payee,'ugnot',1000,1900000000].join('|')
  const digest=createHash('sha256').update('portleaf/v1|'+terms).digest('hex')
  return ['ps1',terms,7,digest,1800000000].join('|')
}
const digest=receipt().split('|')[13]
const poll='### Poll 7 · PL '+digest+'\n\n**closed** · 4 sealed · 2 yes · 1 no\n\n'+
  'Reveal from 2026-03-02T06:30:00Z until 2026-03-02T07:00:00Z\n\n'

function mock(line,{log=[],network=chain,second=line,sync={},height='0',error=null}={}) {
  return async (url,opts)=>{
    const u=new URL(url), first=u.hostname==='onyx.rpc.onbloc.xyz'
    log.push(u)
    assert.equal(opts.redirect,'error')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.cache,'no-store')
    assert.equal(opts.referrerPolicy,'no-referrer')
    assert.equal(opts.body,undefined)
    const result=u.pathname==='/status' ? {
      node_info:{network},
      sync_info:{latest_block_time:new Date().toISOString(),catching_up:false,
        latest_block_height:first?'202':'200',...(first ? sync : {})}
    } : {response:{Height:height,ResponseBase:{
      Error:error,Data:Buffer.from(first?line:second).toString('base64')
    }}}
    return {ok:true,json:async()=>({result})}
  }
}

test('two Onyx nodes agree on Seal path and poll at lower tip, with no client digest in requests',async()=>{
  const log=[]
  assert.deepEqual(await readReceipt(chain,owner,id,mock(receipt(),{log})),
    {line:receipt(),height:200,providers:2})
  assert.deepEqual(await readPoll(chain,7,digest,mock(poll,{log,height:200})),
    {phase:'closed',yes:2,no:1,sealed:4,height:200,providers:2})
  assert.deepEqual(log.filter(u=>u.pathname!=='/status').map(u=>{
    assert.equal(u.pathname,'/abci_query')
    assert.deepEqual([...u.searchParams.keys()],['path','data','height'])
    assert.equal(u.searchParams.get('path'),'"vm/qrender"')
    assert.equal(u.searchParams.get('height'),'200')
    return Buffer.from(u.searchParams.get('data').slice(2),'hex').toString()
  }),[...Array(2).fill(SEAL_REALM+':receipt/'+owner+'/'+id),...Array(2).fill(REALM+':poll/7')])
})

test('mainnet has its own endpoint and will not accept an Onyx receipt',async()=>{
  const log=[]
  const result=await readReceipt(main,owner,id,mock(receipt(main),{log,network:main}))
  assert.equal(result.providers,1)
  assert.deepEqual(log.map(u=>u.hostname),['rpc.gno.land','rpc.gno.land'])
  await assert.rejects(readReceipt(main,owner,id,mock(receipt(),{network:main})))
})

test('invalid lookup coordinates never leave the device',async()=>{
  const log=[], read=mock('missing',{log})
  for (const args of [['dev',owner,id],[chain,payee.slice(1),id],[chain,owner,id+'/more'],[chain,owner,[id]]]) {
    await assert.rejects(readReceipt(...args,read))
  }
  for (const args of [[chain,0,digest],[chain,'7',digest],[chain,7,hash.toUpperCase()]]) {
    await assert.rejects(readPoll(...args,read))
  }
  assert.equal(log.length,0)
})

test('bad status or excessive height skew stops both queries before the public reference is sent',async()=>{
  for (const options of [{network:main},{sync:{latest_block_height:203}},
    {sync:{catching_up:true}},{sync:{latest_block_time:'2000-01-01T00:00:00Z'}}]) {
    const log=[]
    await assert.rejects(readReceipt(chain,owner,id,mock(receipt(),{...options,log})))
    assert.ok(log.every(u=>u.pathname==='/status'))
  }
})

test('one failed peer, conflicts, errors, oversized or malformed receipts are inconclusive',async()=>{
  const good=receipt()
  const read=mock(good)
  await assert.rejects(readReceipt(chain,owner,id,(url,opts)=>url.startsWith('https://onyx.')
    ? Promise.reject(Error('offline')) : read(url,opts)))
  for (const options of [{second:'missing'},{second:good.replace('1800000000','0')},
    {height:150},{error:{message:'no realm'}}]) {
    await assert.rejects(readReceipt(chain,owner,id,mock(good,options)))
  }
  for (const line of ['missing','x'.repeat(2048),good+'|extra',good.replace(owner,payee),
    good.replace(id,'0'.repeat(32)),good.replace(hash,'bad'),good.replace('|1000|','|1e3|'),
    good.replace('|7|','|0|'),good.replace('1800000000','1900000000')]) {
    await assert.rejects(readReceipt(chain,owner,id,mock(line)))
  }
})

test('v1 polls require the exact title, counts and opening window',async()=>{
  const voting=poll.replace('closed','voting').replace('2 yes · 1 no','0 yes · 0 no')
  assert.equal((await readPoll(chain,7,digest,mock(voting))).phase,'voting')
  assert.equal((await readPoll(chain,7,digest,mock(poll.replace('closed','reveal')))).phase,'reveal')
  for (const line of ['Poll not found',poll.replace(digest,hash),poll.replace('7 ·','8 ·'),
    poll.replace('2 yes','4 yes'),poll.replace('2 yes','02 yes'),poll.replace('closed','voting'),
    poll.replace('closed','done'),poll.replace('07:00','06:00'),poll.replace('03-02','02-30'),
    poll.slice(0,-1),poll+'extra']) {
    await assert.rejects(readPoll(chain,7,digest,mock(line)))
  }
  await assert.rejects(readPoll(chain,7,digest,mock(poll,{second:voting})))
})

test('funding proof agrees on height, digest, charge state and exact issue time',async()=>{
  const {readFunding}=await import('../docs/seal-network.js')
  const r={chain,owner,id,digest,issuedAt:0}
  const log=[]
  const line='pf1|'+digest+'|reserved|0'
  assert.equal(await readFunding(r,199,mock(line,{log})),'reserved')
  assert.ok(log.filter(u=>u.pathname==='/abci_query').every(u=>u.searchParams.get('height')==='199'))
  for (const bad of [line+'|',line.replace(digest,'a'.repeat(64)),line.replace('reserved','sponsored'),line.replace('|0','|4')]) {
    await assert.rejects(()=>readFunding(r,200,mock(bad)))
  }
  for(const h of [0,180,201])await assert.rejects(()=>readFunding(r,h,mock(line)))
  const used='pf1|'+digest+'|sponsored|123'
  assert.equal(await readFunding({...r,issuedAt:123},200,mock(used)),'sponsored')
  await assert.rejects(()=>readFunding({...r,issuedAt:123},200,mock(used.replace('sponsored','refunded'))))
})
