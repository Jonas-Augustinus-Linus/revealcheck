import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {inspect,compare} from '../docs/core.js'
import {voter} from '../docs/samples.js'

const house='gno.land/r/g1gk2pslhmpps3net7957gm64tw3lu97dw20jrnz/house/v1'
const chapter='gno.land/r/g1knxnvg0h96mzt62n3j75tmja2gx0njj04ua4mp/chapter/v2'
const candidate='g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5'
const digest=text=>createHash('sha256').update(text).digest('hex')
const salt='sample-recovery-only'
const voteHash=digest(['chapter/v1','studio','4',voter,candidate,salt].join('|'))
const vote=['Chapter sealed vote.','organisation: studio','election: 4','voter: '+voter,
  'candidate: Artist ('+candidate+')','salt: '+salt,'sealed hash: '+voteHash].join('\n')
const sale={v:1,house,chain:'onyx-1',lot:'1',bid:'60000000',salt:'00ff',bidder:candidate,
  hash:'0004523f329414ace851d419530256cd0ffa758b4fe88d8624792dd542ce748d'}

test('external comparisons retain only public lookup fields, never an opening',async()=>{
  const file=await inspect(vote)
  assert.deepEqual(file.context,{org:'studio',poll:'4',voter})
  assert.ok(!JSON.stringify(file).includes(candidate) && !JSON.stringify(file).includes(salt))
  const receipt=await inspect(JSON.stringify(sale))
  assert.deepEqual(receipt.context,{chain:'onyx-1',realm:house,poll:'1',voter:candidate})
  assert.ok(!JSON.stringify(receipt).includes(sale.bid))
  assert.equal(compare(receipt,{hash:sale.hash,context:receipt.context}),'other')
})

test('compare resolves the selected public row before comparing hashes',async()=>{
  const file=await inspect(vote)
  const ref={lookup:f=>f.context.voter===voter?{hash:voteHash}:undefined}
  assert.equal(compare(file,ref),'match')
  assert.equal(compare(file,{lookup:()=>({other:true})}),'other')
  assert.equal(compare(file,{lookup:()=>undefined}),'unknown')
})

const election={app:'chapter',org:'studio',id:'4'}
const lot={app:'hushbid',id:'1'}
const back=chapter.slice(8)+':org/studio/e/4'
const row='| `'+voter+'` | `'+voteHash+'` | not opened |\n'
const prefix='# Opened ballots: election 4\n\n[Back to the election]('+back+')\n\n'+
  'Each opened vote is public. Sealed votes that were never opened are listed without a choice.\n\n'
const table=prefix+'| Voter | Sealed hash | Opened for |\n|---|---|---|\n'+row
const bid='("1|'+candidate+'|'+sale.hash+'|1," string)'
function rpc(first,second=first,log=[],overrides={}) {
  return async (url,opts)=>{
    const u=new URL(url), peer=u.hostname==='onyx.rpc.onbloc.xyz'
    const status=u.pathname==='/status'
    const result=status?{node_info:{network:'onyx-1'},sync_info:{
      latest_block_time:new Date().toISOString(),catching_up:false,
      latest_block_height:peer?'202':'201', ...overrides
    }}:{response:{Height:'0',ResponseBase:{Data:Buffer.from(peer?first:second).toString('base64')}}}
    log.push({u,opts,status})
    return {ok:true,json:async()=>({result})}
  }
}
test('Chapter matches by voter on device and requests a common height without a voter',async()=>{
  const {lookupBoard}=await import('../docs/partners.js')
  const log=[]
  const board=await lookupBoard(election,rpc(table,table,log))
  assert.equal(board.height,201)
  assert.equal(board.count,1)
  const file=await inspect(vote)
  assert.equal(compare(file,board),'match')
  assert.equal(board.lookup(file).opened,false)
  assert.equal(compare(await inspect(JSON.stringify(sale)),board),'other')
  assert.equal(compare(file,await lookupBoard(election,rpc(table.replace(voteHash,'b'.repeat(64))))),'different')
  assert.equal(compare(file,await lookupBoard(election,rpc(table.replace(voter,candidate)))),'unknown')
  assert.equal(compare(file,await lookupBoard(election,rpc(prefix+'No sealed votes.\n'))),'unknown')
  assert.equal(log.length,4)
  for(const {u,opts,status} of log) {
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'no-referrer')
    if(!status) {
      assert.equal(u.searchParams.get('height'),'201')
      assert.equal(Buffer.from(u.searchParams.get('data').slice(2),'hex').toString(),chapter+':org/studio/e/4/ballots')
    }
  }
})

test('Hushbid compares a full lot locally, binds house and chain, and drops the opening',async()=>{
  const {lookupBoard}=await import('../docs/partners.js')
  const log=[]
  const board=await lookupBoard(lot,rpc(bid,bid,log))
  const file=await inspect(JSON.stringify(sale))
  assert.equal(compare(file,board),'match')
  assert.deepEqual(board.lookup(file),{hash:sale.hash,opened:true})
  for (const change of [{house:'billboard'},{chain:'dev'},{chain:undefined},{house:undefined}]) {
    const other=await inspect(JSON.stringify({...sale,...change}))
    assert.equal(compare(other,board),'other')
    assert.equal(compare(other,{hash:sale.hash}),'match')
  }
  for(const {u} of log.filter(x=>!x.status)){
    const text=Buffer.from(u.searchParams.get('data').slice(2),'hex').toString()
    assert.ok(text.startsWith(house+'.'))
    for(const privateValue of [candidate,sale.hash,sale.salt,sale.bid]) assert.ok(!text.includes(privateValue))
  }
})

test('two fresh peers must agree on a complete, unique, correctly scoped board',async()=>{
  const {lookupBoard}=await import('../docs/partners.js')
  for(const data of [table+row, table.replace('studio','other'),table.replace('not opened','unknown'),
    table.replace(voter,'g1invalid'), table.replace(voteHash,'bad'),table+'trailing', 'missing']) {
    await assert.rejects(lookupBoard(election,rpc(data)))
  }
  for(const data of [bid.replace('1|','2|'),bid.replace('|1,','|0,broken'),bid.replace('|1,','|2,')]) {
    await assert.rejects(lookupBoard(lot,rpc(data)))
  }
  await assert.rejects(lookupBoard(election,rpc(table,table.replace(voteHash,'f'.repeat(64)))))
  await assert.rejects(lookupBoard(lot,rpc(bid,bid.replace('|1,','|0,'))))
  await assert.rejects(lookupBoard(election,rpc(table,table,[],{catching_up:true})))
  const good=rpc(table)
  await assert.rejects(lookupBoard(election,(url,opt)=>url.includes('onbloc')?good(url,opt):Promise.reject(Error('offline'))))
  const log=[]
  for(const input of [{...election,org:'foo/bar'},{...lot,id:'1.0'},{...lot,id:'1")'},{...lot,id:'0'},{...lot,app:'other'}])
    await assert.rejects(lookupBoard(input,rpc(table,table,log)))
  assert.equal(log.length,0)
})

test('Hushbid cannot open amounts outside the positive signed 64-bit range',async()=>{
  function receipt(bid) {
    const hash=digest(['hushbid/v1',sale.lot,bid,sale.salt,sale.bidder].join('|'))
    return JSON.stringify({...sale,bid,hash})
  }
  assert.ok((await inspect(receipt('9223372036854775807'))).intact)
  await assert.rejects(inspect(receipt('9223372036854775808')))
  await assert.rejects(inspect(receipt('1'.repeat(40))))
})
