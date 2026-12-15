// Optional, local-only integration test. Requires gnodev/gnokey v1.8.1 on PATH,
// GNOROOT pointing to the matching sources and Node 22+. Takes about 2 minutes.
import assert from 'node:assert/strict'
import {spawn, spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {REALM, address, prepare, sha} from '../docs/core.js'
import {SEAL_REALM, digest, parseReceipt} from '../docs/seal-core.js'

const root=fileURLToPath(new URL('../',import.meta.url))
assert(process.env.GNOROOT,'Set GNOROOT to the gno v1.8.1 source directory')
const gno=resolve(process.env.GNOROOT)
const home=mkdtempSync(join(tmpdir(),'seal-smoke-'))
const keys=join(home,'keys')
const password=randomBytes(24).toString('hex')
const options={cwd:home,env:{PATH:process.env.PATH,HOME:home,GNOROOT:gno,TMPDIR:home,
  XDG_CONFIG_HOME:home,XDG_DATA_HOME:home}}
let node

async function port() {
  const s=createServer().listen(0,'127.0.0.1')
  await once(s,'listening')
  const number=s.address().port
  await new Promise(resolve=>s.close(resolve))
  return number
}

function key(...args) {
  const result=spawnSync('gnokey',args,{...options,encoding:'utf8',timeout:20000,
    input:password+'\n'+password+'\n'})
  if (result.error) throw result.error
  const output=result.stdout+'\n'+result.stderr
  if (result.status!==0) throw Error(output.slice(0,2400))
  return output
}

function account(name) {
  const text=key('add','-home',keys,'-insecure-password-stdin','-nobackup',name)
  const who=text.match(/addr: (g1[a-z0-9]{38})/)?.[1]
  assert(address(who),'Expected a fresh local account')
  return who
}

async function waitFor(fn,seconds) {
  const until=Date.now()+seconds*1000
  while (Date.now()<until && node.exitCode===null) {
    if(await fn()) return
    await pause(1000)
  }
  throw Error('Timed out waiting for local dev chain')
}

async function run() {
  const owner=account('owner'), issuer=account('issuer')
  const remote='127.0.0.1:'+await port()
  const testSeal=join(home,'seal')
  cpSync(join(root,'seal'),testSeal,{recursive:true})
  const file=join(testSeal,'seal.gno')
  const source=readFileSync(file,'utf8')
  const updated=source.replace(/^const initialHolder = address\("g1[a-z0-9]{38}"\)$/m,
    'const initialHolder = address("'+owner+'")')
  assert(updated!==source,'Could not set disposable holder')
  writeFileSync(file,updated)
  cpSync(join(root,'simulation','local-reserve.gno.txt'),join(testSeal,'demo.gno'))
  const packages=['avl','cford32','seqid','ufmt','grc20'].map(name=>
    join(gno,'examples/gno.land/p/nt',name,'v0'))
  packages.push(join(root,'realm'),testSeal)
  node=spawn('gnodev',['local','-home',keys,'-chain-id','dev','-empty-blocks','-no-web',
    '-no-watch','-unsafe-api=false','-node-rpc-listener',remote,
    ...packages.flatMap(dir=>['-extra-root',dir])],{...options,stdio:'ignore'})
  await once(node,'spawn')
  const query=(realm,path)=>{
    const out=key('query','-home',keys,'-remote',remote,'-data',realm+':'+path,'vm/qrender')
    assert(out.includes('data: '),'No response data')
    return out.split('data: ')[1].trim()
  }
  const call=(name,realm,fn,...args)=>key('maketx','call','-home',keys,
    '-insecure-password-stdin','-remote',remote,'-chainid','dev','-gas-fee','100000ugnot',
    '-gas-wanted','50000000','-max-deposit','5000000ugnot','-pkgpath',realm,'-func',fn,
    ...args.flatMap(arg=>['-args',String(arg)]),name)
  const balance=who=>query(SEAL_REALM,'balance/'+who)
  await waitFor(async()=>{
    const status=await fetch('http://'+remote+'/status',{redirect:'error',signal:AbortSignal.timeout(2000)})
      .then(r=>r.json()).catch(()=>null)
    return status?.result?.node_info?.network==='dev' && +status.result.sync_info.latest_block_height>0
  },20)
  assert.equal(balance(owner),'10')
  call('owner',SEAL_REALM,'Transfer',issuer,1)
  assert.equal(balance(owner),'9')
  assert.equal(balance(issuer),'1')
  const sell=quote=>call('issuer',SEAL_REALM,'DemoSell',quote)
  const burn=name=>call(name,SEAL_REALM,'DemoBurn')
  assert.throws(()=>sell(1),/outside demo reserve/)
  console.log('Transfer OK. No reserve before issuance.')
  const id=randomBytes(16).toString('hex'), fileHash=await sha('Reviewed document')
  const amount='1300000', expires=Math.floor(Date.now()/1000)+600
  const request={chain:'dev',owner,issuer,id,fileHash,payee:owner,amount,expires}
  const title='PL '+await digest(request)
  call('owner',REALM,'Create',title,60,60)
  const poll=()=>query(REALM,'poll/1')
  assert(poll().includes(title))
  call('owner',SEAL_REALM,'Open',id,issuer,fileHash,owner,amount,expires,1)
  const receipt=()=>query(SEAL_REALM,'receipt/'+owner+'/'+id)
  const parse=()=>parseReceipt(receipt(),'dev',owner,id)
  assert.equal((await parse()).issuedAt,0)
  const funding=()=>query(SEAL_REALM,'funding/'+owner+'/'+id)
  const usage=()=>query(SEAL_REALM,'usage')
  const hash=await digest(request)
  assert.equal(funding(),'pf1|'+hash+'|issuer|0')
  call('owner',SEAL_REALM,'Sponsor',id,hash)
  assert.equal(funding(),'pf1|'+hash+'|reserved|0')
  assert.equal(usage(),'pu1|0|0|1|0')
  assert.equal(balance(owner),'8')
  assert.throws(()=>call('owner',SEAL_REALM,'Reclaim',id),/request still active/)
  console.log('Sponsor OK. No early reclaim.')
  const vote=await prepare('dev',1,owner,'yes')
  call('owner',REALM,'Commit',1,0,vote.hash)
  assert(poll().includes('1 sealed'))
  console.log('Open and Commit OK. Waiting for reveal window.')
  await waitFor(()=>poll().includes('**reveal**'),80)
  call('owner',REALM,'Reveal',1,'yes',vote.salt)
  assert(poll().includes('1 yes'))
  console.log('Reveal OK. Waiting for poll close.')
  await waitFor(()=>poll().includes('**closed**'),80)
  const issue=hash=>call('issuer',SEAL_REALM,'Issue',owner,id,hash,owner,amount)
  assert.throws(()=>issue('0'.repeat(64)),/terms mismatch/)
  assert.equal(balance(issuer),'1')
  issue(fileHash)
  const issued=await parse()
  assert(issued.issuedAt>0)
  assert.equal(issued.digest,await digest(request))
  assert.equal(issued.poll,1)
  assert.equal(funding(),'pf1|'+hash+'|sponsored|'+issued.issuedAt)
  assert.equal(usage(),'pu1|0|1|0|0')
  assert.throws(()=>issue(fileHash),/already issued/)
  assert.deepEqual(await parse(),issued)
  assert.equal(balance(issuer),'1')
  assert.match(query(SEAL_REALM,''),/9 of 10/)
  console.log('Issue OK. Mismatch and duplicate rejected. Supply 9/10.')
  assert.throws(()=>sell(250001),/outside demo reserve/)
  assert.throws(()=>burn('owner'),/no demo burn/)
  sell(250000)
  assert.equal(balance(issuer),'0')
  assert.match(query(SEAL_REALM,''),/9 of 10/)
  assert.throws(()=>burn('issuer'),/no demo burn/)
  burn('owner')
  assert.match(query(SEAL_REALM,''),/8 of 10/)
  assert.throws(()=>burn('owner'),/no demo burn/)
  // Burning treasury credits never refills the budget.
  assert.throws(()=>call('owner',SEAL_REALM,'DemoSell',1),/outside demo reserve/)
  assert.equal(balance(owner),'8')
  assert.deepEqual(await parse(),issued)
  console.log('Simulated reserve spent. Treasury burn OK. Supply 8/10, no coins exchanged.')
}

const abort=()=>node?.kill('SIGTERM')
process.once('SIGINT',abort)
process.once('SIGTERM',abort)
try {
  await run()
} finally {
  if(node?.pid && node.exitCode===null && !node.signalCode) {
    const done=once(node,'exit')
    abort()
    const timer=setTimeout(()=>node.kill('SIGKILL'),3000)
    await done
    clearTimeout(timer)
  }
  rmSync(home,{recursive:true,force:true})
}
