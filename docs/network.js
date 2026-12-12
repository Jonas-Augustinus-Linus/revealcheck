// Only the user-entered public reference is sent, never imported backup values.
import {address,pollId,parseProof,REALM,toHex} from './core.js'
const endpoints = ['https://onyx.rpc.onbloc.xyz','https://rpc.onyx.testnets.gno.land']
export async function lookup(poll, voter, read=fetch) {
  if (!address(voter) || !pollId(poll)) throw Error('Invalid public context')
  const context = {chain:'onyx-1', realm:REALM, poll, voter}
  const key = toHex(new TextEncoder().encode(REALM+':proof/'+poll+'/'+voter))
  const answers = await Promise.allSettled(endpoints.map(async rpc => {
    async function get(path) {
      const r = await read(rpc+path,{signal:AbortSignal.timeout(4500),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
      if (!r.ok) throw Error('RPC unavailable')
      return (await r.json()).result
    }
    const [status,query] = await Promise.all([get('/status'),get('/abci_query?path=%22vm%2Fqrender%22&data=0x'+key)])
    const sync=status.sync_info
    const age=Date.now()-Date.parse(sync.latest_block_time)
    const top=Number(sync.latest_block_height)
    if (status.node_info.network!==context.chain || sync.catching_up!==false ||
      !Number.isFinite(age) || age>45000 || age < -10000 || !pollId(top)) throw Error('Unsynced')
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
  const results=await Promise.any(endpoints.map(async rpc=>{
    const res=await read(rpc+'/abci_query?path=%22vm%2Fqpkgmeta_json%22&data=0x'+key,
      {signal:AbortSignal.timeout(6500),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
    const meta=JSON.parse(atob((await res.json()).result.response.ResponseBase.Data))
    if(meta.path!==REALM || !['inert','active','enabled'].includes(meta.status)) throw Error('Unknown status')
    return {pending:meta.status==='inert' || !!meta.pending, height:meta.height}
  }))
  return results
}
