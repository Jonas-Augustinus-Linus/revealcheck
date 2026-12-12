import {test} from 'node:test'
import assert from 'node:assert/strict'
import {REALM} from '../docs/core.js'
import {checkRealm} from '../scripts/readiness.mjs'

test('no live claim for absent, parked, unreachable or unrelated renders', async()=>{
  for(const network of ['onyx-1','gnoland-1']) {
    const page=(network==='onyx-1'?'https://onyx.testnets.':'https://')+REALM
    const cases=[
      [{status:'absent'},0,'','absent'],
      [{status:'inert',height:2},0,'','pending'],
      [{status:'live',height:2,pending:true},0,'','pending'],
      [{status:'live',height:2},404,'','render unavailable'],
      [{status:'live',height:2},200,'Page not found','render unavailable'],
      [{status:'live',height:2},200,'Which backup opens your latest vote? Never post a backup file.','live']
    ]
    for(const [fields,http,html,expected] of cases){
      let pages=0
      const read=async(url,options)=>{
        assert.equal(options.credentials,'omit')
        assert.equal(options.redirect,'error')
        if(url===page) {
          pages++
          return {ok:http===200,text:async()=>html}
        }
        const result=url.endsWith('/status')?{
          node_info:{network},sync_info:{latest_block_height:'9',latest_block_time:new Date().toISOString(),catching_up:false}
        }:{response:{Height:0,ResponseBase:{Data:btoa(JSON.stringify({path:REALM,...fields}))}}}
        return {ok:true,json:async()=>({result})}
      }
      const status=await checkRealm(network,read)
      assert.equal(status.status,expected)
      assert.equal(status.ready,expected==='live')
      assert.equal(pages,http?1:0)
    }
  }
})
