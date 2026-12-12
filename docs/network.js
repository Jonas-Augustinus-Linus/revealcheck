// Only the user-entered public reference is sent, never imported backup values.
import {address,pollId,parseProof,REALM,toHex} from './core.js'
export function endpoints(chain) {
  if (chain==='onyx-1') return ['https://onyx.rpc.onbloc.xyz','https://rpc.onyx.testnets.gno.land']
  if (chain==='gnoland-1') return ['https://rpc.gno.land']
  throw Error('Unknown network')
}

export function rpcReader(read,rpc,timeout) {
  const signal=AbortSignal.timeout(timeout)
  return async path=>{
    const res=await read(rpc+path,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
    if (!res.ok) throw Error('RPC unavailable')
    const body=await res.json()
    if (body.error || !body.result) throw Error('RPC error')
    return body.result
  }
}

export function freshHeight(status,chain) {
  const sync=status.sync_info
  const age=Date.now()-Date.parse(sync.latest_block_time)
  const top=Number(sync.latest_block_height)
  if (status.node_info.network!==chain || sync.catching_up!==false ||
    ![top,String(top)].includes(sync.latest_block_height) ||
    !Number.isFinite(age) || age>45000 || age < -10000 || !pollId(top)) throw Error('Unsynced')
  return top
}

export async function lookup(poll, voter, read=fetch, chain='onyx-1') {
  if (!address(voter) || !pollId(poll)) throw Error('Invalid public context')
  const context = {chain, realm:REALM, poll, voter}
  const key = toHex(new TextEncoder().encode(REALM+':proof/'+poll+'/'+voter))
  const answers = await Promise.allSettled(endpoints(chain).map(async rpc => {
    const get=rpcReader(read,rpc,4500)
    // Check the selected network before sending a public voter address.
    const status=await get('/status')
    freshHeight(status,chain)
    const {response}=await get('/abci_query?path=%22vm%2Fqrender%22&data=0x'+key)
    const top=freshHeight(status,chain)
    const base=response.ResponseBase
    if (base.Error!=null || typeof base.Data!=='string') throw Error('No record')
    const data=atob(base.Data)
    // An explicit missing poll is a conflicting snapshot, not a transport error.
    if (data==='missing') return null
    const record=parseProof(data, context)
    if (Math.abs(record.height-top)>2 ||
      ![undefined,0,'0',record.height,String(record.height)].includes(response.Height)) throw Error('Outdated')
    return {...record, rpc}
  }))
  const results=answers.filter(r=>r.status==='fulfilled').map(r=>r.value)
  if (results.includes(null)) throw Error('Missing poll')
  results.sort((a,b)=>b.height-a.height)
  const best=results[0]
  if (!best || !results.every(r=>r.hash===best.hash && r.revision===best.revision && r.opened===best.opened && r.phase===best.phase)) throw Error('Unavailable or conflicting')
  return {...best, providers:results.length}
}

// Check deployment metadata without sending a voter address.
export async function deployment(read=fetch, chain='onyx-1') {
  const key=toHex(new TextEncoder().encode(REALM))
  const answers=await Promise.allSettled(endpoints(chain).map(async rpc=>{
    const get=rpcReader(read,rpc,6500)
    // Query this tip explicitly. Gno's metadata height is the submission block,
    // while the outer ABCI Height for VM queries can be zero.
    const status=await get('/status')
    const top=freshHeight(status,chain)
    const {response}=await get('/abci_query?path=%22vm%2Fqpkgmeta_json%22&data=0x'+key+'&height='+top)
    freshHeight(status,chain)
    const base=response.ResponseBase
    if (base.Error!=null || typeof base.Data!=='string' ||
      ![0,'0',top,String(top)].includes(response.Height)) throw Error('Invalid query')
    const meta=JSON.parse(atob(base.Data))
    if (meta.path!==REALM) throw Error('Wrong package')
    // "absent" is a valid result and must conflict with a reported deployment.
    if (meta.status==='absent' && meta.height===undefined && meta.pending===undefined) return {status:'absent'}
    if (!['inert','live'].includes(meta.status) || !pollId(meta.height) || meta.height>top ||
      (meta.pending!==undefined && typeof meta.pending!=='boolean')) throw Error('Invalid metadata')
    return {status:meta.status, pending:meta.status==='inert' || meta.pending===true, height:meta.height}
  }))
  const results=answers.filter(r=>r.status==='fulfilled').map(r=>r.value)
  const first=results[0]
  if (!first || !results.every(r=>r.status===first.status &&
    r.pending===first.pending && r.height===first.height)) throw Error('Unavailable or conflicting')
  return first
}

export async function packageStatus(read=fetch, chain='onyx-1') {
  const {status,pending,height}=await deployment(read,chain)
  if (status==='absent') throw Error('Package not deployed')
  return {pending,height}
}
