// One-shot public reads. This check neither loads a key nor performs a transaction.
import {pathToFileURL} from 'node:url'
import {REALM} from '../docs/core.js'
import {deployment} from '../docs/network.js'

export async function checkRealm(chain, read=fetch) {
  const url=chain==='gnoland-1'?'https://'+REALM:'https://onyx.testnets.'+REALM
  const record=await deployment(read,chain)
  if (record.status==='absent') return {chain,url,status:'absent',ready:false}
  if (record.pending) return {chain,url,status:'pending',height:record.height,ready:false}
  const response=await read(url,{
    signal:AbortSignal.timeout(10000), redirect:'error', credentials:'omit', cache:'no-store'
  })
  const html=response.ok?await response.text():''
  const rendered=html.includes('Which backup opens your latest vote?') &&
    html.includes('Never post a backup file.')
  return {chain,url,status:rendered?'live':'render unavailable',height:record.height,ready:rendered}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const results=await Promise.all(['onyx-1','gnoland-1'].map(async chain=>{
    try { return await checkRealm(chain) }
    catch { return {chain,status:'unconfirmed',ready:false} }
  }))
  console.log(JSON.stringify({checkedAt:new Date().toISOString(),results},null,2))
  if (results.some(record=>!record.ready)) process.exitCode=1
}
