// Read public Onyx boards by ID. No file, address or secret enters the request builder.
import {HOUSE, address, hex, toHex} from './core.js'
import {endpoints, freshHeight, rpcReader} from './network.js'

const CHAPTER='gno.land/r/g1knxnvg0h96mzt62n3j75tmja2gx0njj04ua4mp/chapter/v2'
const chain='onyx-1'
function check(valid) {
  if (!valid) throw Error('Unconfirmed board')
}

function append(rows, voter, hash, opened) {
  check(rows.size<1000 && address(voter) && !rows.has(voter) && hex(hash))
  rows.set(voter,{hash,opened})
}

function parseChapter(data, path, id) {
  // Chapter v2 renders only Markdown. Require the exact known election,
  // backlink, header and every row. A change of renderer needs a review.
  const lines=data.split('\n')
  const expected=[
    '# Opened ballots: election '+id,'',
    '[Back to the election]('+path.slice(8)+')','',
    'Each opened vote is public. Sealed votes that were never opened are listed without a choice.',''
  ]
  check(expected.every(line=>lines.shift()===line) && lines.pop()==='')
  const rows=new Map()
  if (lines.length===1 && lines[0]==='No sealed votes.') return rows
  check(lines.shift()==='| Voter | Sealed hash | Opened for |' &&
    lines.shift()==='|---|---|---|' && lines.length>0)
  for (const line of lines) {
    const match=/^\| `(g1[a-z0-9]{38})` \| `([0-9a-f]{64})` \| (?:`(g1[a-z0-9]{38})`|not opened) \|$/.exec(line)
    check(match && (!match[3] || address(match[3])))
    append(rows,match[1],match[2],!!match[3])
  }
  return rows
}

// House's public lot page omits sealed hashes. This fixed, bounded read
// joins its bidder list to GetBid inside qeval, returning no amounts.
// Only a decimal lot ID can vary. Require complete coverage via BidCount.
function auctionQuery(id) {
  return HOUSE+'.func() string {id:="'+id+'";a:=GetLot(id).Auction;j:=Render("api/lot/"+id);'+
    's:=a.ID+"|";n:=0;for i:=0;i+50<=len(j)&&n<50;i++{if j[i:i+10]!=`"bidder":"`{continue};'+
    'v:=j[i+10:i+50];b,ok:=a.GetBid(address(v));if !ok{return ""};'+
    's+=b.Bidder.String()+"|"+b.Hash+"|";if b.Revealed{s+="1"}else{s+="0"};s+=",";n++;i+=49};'+
    'if n!=a.BidCount(){return ""};return s}()'
}

function parseAuction(data,id) {
  const start='("'+id+'|', end='" string)'
  check(data.startsWith(start) && data.endsWith(end))
  const entries=data.slice(start.length,-end.length).split(',')
  check(entries.pop()==='' && entries.length<=50)
  const rows=new Map()
  for (const entry of entries) {
    const parts=entry.split('|')
    check(parts.length===3 && ['0','1'].includes(parts[2]))
    append(rows,parts[0],parts[1],parts[2]==='1')
  }
  return rows
}

export async function lookupBoard({app,org,id},read=fetch) {
  check(typeof id==='string' && /^[1-9][0-9]{0,18}$/.test(id))
  const chapter=app==='chapter'
  check(chapter ? typeof org==='string' && /^[a-z0-9-]{3,32}$/.test(org) : app==='hushbid')
  const path=chapter?CHAPTER+':org/'+org+'/e/'+id:HOUSE
  const expression=chapter?path+'/ballots':auctionQuery(id)
  const key=toHex(new TextEncoder().encode(expression))
  const peers=endpoints(chain).map(rpc=>rpcReader(read,rpc,7000))
  const status=await Promise.all(peers.map(get=>get('/status')))
  const heights=status.map(s=>freshHeight(s,chain))
  const height=Math.min(...heights)
  check(peers.length===2 && Math.max(...heights)-height<=2)
  const query='/abci_query?path=%22vm%2F'+(chapter?'qrender':'qeval')+'%22&data=0x'+key+'&height='+height
  const payloads=await Promise.all(peers.map(async get=>{
    const {response}=await get(query)
    const base=response.ResponseBase
    check(base.Error==null && [0,'0',height,String(height)].includes(response.Height))
    check(typeof base.Data==='string' && base.Data.length<=262144)
    return atob(base.Data)
  }))
  status.forEach(s=>freshHeight(s,chain))
  check(payloads[0]===payloads[1])
  const rows=chapter?parseChapter(payloads[0],path,id):parseAuction(payloads[0],id)
  return {
    height, count:rows.size, providers:peers.length,
    lookup(file) {
      const ctx=file?.context
      if (!ctx || file.format!==app+'/v1' || ctx.poll!==id ||
        (chapter?ctx.org!==org:ctx.chain!==chain || ctx.realm!==HOUSE)) return {other:true}
      return rows.get(ctx.voter)
    }
  }
}
