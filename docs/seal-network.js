// Only public lookup coordinates reach qrender. A shared recent height and
// matching RPC responses are a consistency check, not a consensus proof.
import {address, hex, pollId, REALM, toHex} from './core.js'
import {endpoints, freshHeight, rpcReader} from './network.js'
import {SEAL_REALM, validId} from './seal-core.js'

function check(value) {
  if (!value) throw Error('Unconfirmed Seal record')
}

async function render(chain, path, read, at) {
  const peers=endpoints(chain).map(rpc=>rpcReader(read,rpc,7000))
  const status=await Promise.all(peers.map(get=>get('/status')))
  const tips=status.map(s=>freshHeight(s,chain))
  const tip=Math.min(...tips)
  const height=at ?? tip
  check(Math.max(...tips)-tip<=2 && Number.isSafeInteger(height) && height>0 && height<=tip && tip-height<=12)

  const key=toHex(new TextEncoder().encode(path))
  const query='/abci_query?path=%22vm%2Fqrender%22&data=0x'+key+'&height='+height
  const replies=await Promise.all(peers.map(async get=>{
    const {response}=await get(query)
    const base=response.ResponseBase
    check(base.Error==null && [0,'0',height,String(height)].includes(response.Height))
    check(typeof base.Data==='string' && base.Data.length>0 && base.Data.length<=1024)
    return base.Data
  }))
  status.forEach(s=>freshHeight(s,chain))
  check(replies.every(v=>v===replies[0]))
  const bytes=atob(replies[0])
  check(btoa(bytes)===replies[0])
  // RevealCheck v1 uses UTF-8 middle dots in the poll heading and tally.
  const line=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
    .decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)))
  return {line,height,providers:peers.length}
}

const decimal=v=>Number.isSafeInteger(+v) && +v>=0 && String(+v)===v

// Validate the wire format and bind the response to this query. The caller
// verifies the terms digest using the same parser as imported receipts.
export async function readReceipt(chain,owner,id,read=fetch) {
  check(address(owner) && validId(id))
  const record=await render(chain,SEAL_REALM+':receipt/'+owner+'/'+id,read)
  const fields=record.line.split('|')
  check(fields.length===15 && fields[0]==='ps1' && fields[1]===chain &&
    fields[2]===SEAL_REALM && fields[3]===REALM && fields[4]===owner && fields[5]===id)
  const [issuer,fileHash,payee,unit,amount,expires,poll,digest,issued]=fields.slice(6)
  check(address(issuer) && hex(fileHash) && address(payee) && unit==='ugnot' && hex(digest))
  check([amount,expires,poll,issued].every(decimal) && +amount>0 && +poll>0 && +issued<+expires)
  return record
}

function timestamp(text) {
  const ms=Date.parse(text)
  check(Number.isFinite(ms) && new Date(ms).toISOString()===text.slice(0,-1)+'.000Z')
  return ms
}

export async function readPoll(chain,poll,expectedDigest,read=fetch) {
  check(pollId(poll) && hex(expectedDigest))
  const {line,height,providers}=await render(chain,REALM+':poll/'+poll,read)
  const lines=line.split('\n')
  check(lines.length===7 && lines[0]==='### Poll '+poll+' · PL '+expectedDigest &&
    lines[1]==='' && lines[3]==='' && lines[5]==='' && lines[6]==='')
  const tally=/^\*\*(voting|reveal|closed)\*\* · (\d+) sealed · (\d+) yes · (\d+) no$/.exec(lines[2])
  check(tally && tally.slice(2).every(decimal))
  const [,phase]=tally
  const [sealed,yes,no]=tally.slice(2).map(Number)
  check(yes+no<=sealed && (phase!=='voting' || yes+no===0))
  const times=/^Reveal from (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) until (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$/.exec(lines[4])
  check(times)
  const duration=timestamp(times[2])-timestamp(times[1])
  check(duration>=60000 && duration<=604800000)
  return {phase,yes,no,sealed,height,providers}
}

// Read at the receipt height, so pending sponsorship and later issue cannot mix.
export async function readFunding(r,height,read=fetch) {
  check(address(r.owner) && validId(r.id) && hex(r.digest) && Number.isSafeInteger(height))
  const {line}=await render(r.chain,SEAL_REALM+':funding/'+r.owner+'/'+r.id,read,height)
  const [prefix,digest,status,issuedAt,...rest]=line.split('|')
  check(!rest.length && prefix==='pf1' && digest===r.digest && issuedAt===String(r.issuedAt))
  check((r.issuedAt?['issuer','sponsored']:['issuer','reserved','refunded']).includes(status))
  return status
}
