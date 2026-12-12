// Only the user-entered public reference is sent, never imported backup values.
import {address,pollId,parseProof,REALM,toHex} from './core.js'
const endpoints = ['https://onyx.rpc.onbloc.xyz','https://rpc.onyx.testnets.gno.land']

function rpcReader(read,rpc,timeout) {
  const signal=AbortSignal.timeout(timeout)
  return async path=>{
    const res=await read(rpc+path,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
    if (!res.ok) throw Error('RPC unavailable')
    const body=await res.json()
    if (body.error || !body.result) throw Error('RPC error')
    return body.result
  }
}

function freshHeight(status) {
  const sync=status.sync_info
  const age=Date.now()-Date.parse(sync.latest_block_time)
  const top=Number(sync.latest_block_height)
  if (status.node_info.network!=='onyx-1' || sync.catching_up!==false ||
    !Number.isFinite(age) || age>45000 || age < -10000 || !pollId(top)) throw Error('Unsynced')
  return top
}

export async function lookup(poll, voter, read=fetch) {
  if (!address(voter) || !pollId(poll)) throw Error('Invalid public context')
  const context = {chain:'onyx-1', realm:REALM, poll, voter}
  const key = toHex(new TextEncoder().encode(REALM+':proof/'+poll+'/'+voter))
  const answers = await Promise.allSettled(endpoints.map(async rpc => {
    const get=rpcReader(read,rpc,4500)
    const [status,query] = await Promise.all([get('/status'),get('/abci_query?path=%22vm%2Fqrender%22&data=0x'+key)])
    const top=freshHeight(status)
    const base=query.response.ResponseBase
    if (base.Error || !base.Data) throw Error('No record')
    const record=parseProof(atob(base.Data), context)
    if (Math.abs(record.height-top)>2) throw Error('Outdated')
    return {...record, rpc}
  }))
  const results=answers.filter(r=>r.status==='fulfilled').map(r=>r.value).sort((a,b)=>b.height-a.height)
  const best=results[0]
  if (!best || !results.every(r=>r.hash===best.hash && r.revision===best.revision && r.opened===best.opened && r.phase===best.phase)) throw Error('Unavailable or conflicting')
  return {...best, providers:results.length}
}

// Check deployment metadata without sending a voter address.
export async function packageStatus(read=fetch) {
  const key=toHex(new TextEncoder().encode(REALM))
  const answers=await Promise.allSettled(endpoints.map(async rpc=>{
    const get=rpcReader(read,rpc,6500)
    // Query this tip explicitly. Gno's metadata height is the submission block,
    // while the outer ABCI Height for VM queries can be zero.
    const top=freshHeight(await get('/status'))
    const {response}=await get('/abci_query?path=%22vm%2Fqpkgmeta_json%22&data=0x'+key+'&height='+top)
    const base=response.ResponseBase
    if (base.Error!=null || typeof base.Data!=='string' ||
      ![0,'0',top,String(top)].includes(response.Height)) throw Error('Invalid query')
    const meta=JSON.parse(atob(base.Data))
    if (meta.path!==REALM) throw Error('Wrong package')
    // "absent" is a valid result and must conflict with a reported deployment.
    if (meta.status==='absent') return {status:'absent'}
    if (!['inert','live'].includes(meta.status) || !pollId(meta.height) || meta.height>top ||
      (meta.pending!==undefined && typeof meta.pending!=='boolean')) throw Error('Invalid metadata')
    return {status:meta.status, pending:meta.status==='inert' || meta.pending===true, height:meta.height}
  }))
  const results=answers.filter(r=>r.status==='fulfilled').map(r=>r.value)
  const first=results[0]
  if (!first || first.status==='absent' || !results.every(r=>r.status===first.status &&
    r.pending===first.pending && r.height===first.height)) throw Error('Unavailable or conflicting')
  return {pending:first.pending, height:first.height}
}
