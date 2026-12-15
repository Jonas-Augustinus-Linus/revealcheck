// Builds a source-only review bundle. Only 'check' and 'status' issue public GETs.
// No keybase, account queries, signatures, simulations or transactions.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
export const creator='g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr'
export const paths={
  realm:'gno.land/r/'+creator+'/revealcheck/v1',
  seal:'gno.land/r/'+creator+'/portleaf/v1',
  grc20:'gno.land/p/nt/grc20/v0'
}
const networks={
  'onyx-1':['https://rpc.onyx.testnets.gno.land','https://onyx.rpc.onbloc.xyz'],
  'gnoland-1':['https://rpc.gno.land']
}
const helpers=['DEPLOY-SEAL.md','scripts/prepare-seal.mjs']
const modules=['realm','seal']
const sha=data=>createHash('sha256').update(data).digest('hex')
const check=(ok,why)=>{if(!ok)throw Error(why)}

function file(path) {
  check(lstatSync(path).isFile(),'Regular files only: '+path)
  return readFileSync(path)
}

// Fail closed on new source files until their inclusion has been reviewed.
const include={realm:['ballot.gno','gnomod.toml','render.gno'],seal:['gnomod.toml','poll.gno','seal.gno']}
function sources(dir,target,packaged) {
  const folder=join(dir,target)
  check(lstatSync(folder).isDirectory(),'Not a source directory')
  const names=readdirSync(folder).filter(n=>packaged || n==='gnomod.toml' || n.endsWith('.gno') && !n.endsWith('_test.gno')).sort()
  check(names.join('|')===include[target].join('|'),'Unreviewed or missing files in '+target)
  const files=Object.fromEntries(names.map(n=>[n,file(join(folder,n))]))
  const mod=files['gnomod.toml'].toString()
  check(mod.trim()==='module = "'+paths[target]+'"\ngno = "0.9"','Wrong module or namespace')
  if(target==='seal'){
    const body=files['seal.gno'].toString()
    check(body.includes('const initialHolder = address("'+creator+'")') &&
      body.includes('const sealRealm = "'+paths.seal+'"') && body.includes('const voteRealm = "'+paths.realm+'"') &&
      body.includes('"'+paths.grc20+'"') && files['poll.gno'].toString().includes('"'+paths.realm+'"'),
    'Unexpected issuer or dependencies')
  }
  return files
}

function payload(dir,packaged) {
  const files=new Map(helpers.map(name=>[name,file(join(dir,name))]))
  for(const chain of Object.keys(networks)) {
    const base=packaged?join(dir,chain):dir
    if(packaged)check(lstatSync(base).isDirectory(),'Invalid chain folder')
    for(const target of modules) {
      for(const [name,bytes] of Object.entries(sources(base,target,packaged))) {
        files.set([chain,target,name].join('/'),bytes)
      }
    }
  }
  return files
}

function manifest(files) {
  return [...files.keys()].sort().map(name=>sha(files.get(name))+'  '+name+'\n').join('')
}

export function verifyBundle(dir) {
  const files=payload(dir,true)
  check(file(join(dir,'SHA256SUMS')).toString()===manifest(files),'Bundle checksum mismatch')
  return files
}

export function build(dest,source=root) {
  const dir=resolve(dest)
  const files=payload(source,false)
  files.set('SHA256SUMS',Buffer.from(manifest(files)))
  mkdirSync(dir,{mode:0o700}) // exclusive, never reuse or clean an existing destination
  for(const [name,bytes] of files){
    const path=join(dir,name)
    mkdirSync(join(path,'..'),{recursive:true})
    writeFileSync(path,bytes,{flag:'wx'})
  }
  verifyBundle(dir)
  // Fixed order, permissions, timestamp and stored bytes. No OS metadata.
  const archive='Seal-signer.zip'
  execFileSync('python3',['-I','-c',[
    'from zipfile import ZipFile, ZipInfo',
    'from pathlib import Path',
    'import sys',
    'with ZipFile(sys.argv[1], "x") as z:',
    ' for name in sys.argv[2:]:',
    '  info = ZipInfo("Seal-signer/" + name)',
    '  info.create_system = 3',
    '  info.external_attr = 0o100644 << 16',
    '  z.writestr(info, Path(name).read_bytes())'
  ].join('\n'),archive,...[...files.keys()].sort()],{cwd:dir})
  return {archive:join(dir,archive),sha256:sha(file(join(dir,archive)))}
}

async function get(rpc,path,read) {
  const res=await read(rpc+path,{method:'GET',signal:AbortSignal.timeout(12000),redirect:'error',credentials:'omit',cache:'no-store'})
  check(res.ok,'RPC unavailable')
  const body=await res.json()
  check(!body.error && body.result,'RPC error')
  return body.result
}

async function observe(chain,rpc,read,files) {
  const status=await get(rpc,'/status',read)
  const sync=status.sync_info
  const height=Number(sync.latest_block_height)
  const age=()=>Date.now()-Date.parse(sync.latest_block_time)
  const fresh=()=>check(status.node_info.network===chain && sync.catching_up===false &&
    Number.isSafeInteger(height) && height>0 && age()>=-10000 && age()<=45000,'Wrong chain or stale RPC')
  fresh()
  const query=async(route,key)=>{
    const path='/abci_query?path=%22vm%2F'+route+'%22&data=0x'+Buffer.from(key).toString('hex')+'&height='+height
    const {response}=await get(rpc,path,read)
    const {Data,Error:err}=response.ResponseBase
    check(err==null && [height,String(height),0,'0'].includes(response.Height) &&
      typeof Data==='string' && Data.length>0 && Data.length<250000,'Invalid ABCI response')
    const raw=Buffer.from(Data,'base64')
    check(raw.toString('base64')===Data,'Invalid RPC encoding')
    return raw
  }
  const entries=await Promise.all(Object.entries(paths).map(async ([target,path])=>{
    const m=JSON.parse((await query('qpkgmeta_json',path)).toString())
    check(m.path===path,'Wrong package')
    if(m.status==='absent') {
      check(Object.keys(m).length===2,'Ambiguous package absence')
      return [target,{status:m.status}]
    }
    check(['inert','live'].includes(m.status) && (target==='grc20' || m.creator===creator) &&
      (m.pending===undefined || typeof m.pending==='boolean') &&
      (target==='grc20' && m.height===undefined || Number.isSafeInteger(m.height) && m.height>0 && m.height<=height),
      'Untrusted package metadata: '+path)
    const pending=m.status==='inert' || m.pending===true || !!m.reason
    if(!pending && target!=='grc20'){
      const names=(await query('qfile',path)).toString().trim().split('\n').sort()
      check(names.join('|')===include[target].join('|'),'Live source list differs: '+path)
      await Promise.all(names.map(async name=>{
        const actual=await query('qfile',path+'/'+name)
        const expected=files.get([chain,target,name].join('/'))
        // Chain records addpkg metadata after the submitted module declaration.
        const same=name==='gnomod.toml'
          ? actual.toString().split('\n[addpkg]')[0].trim()===expected.toString().trim()
          : actual.equals(expected)
        check(same,'Live source differs: '+path+'/'+name)
      }))
    }
    return [target,{status:m.status,creator:m.creator,height:m.height,pending,reason:m.reason}]
  }))
  fresh()
  return {height,packages:Object.fromEntries(entries)}
}

export async function inspect(dir,chain,read=fetch) {
  check(Object.hasOwn(networks,chain),'Unknown network')
  const files=verifyBundle(dir)
  const views=await Promise.all(networks[chain].map(rpc=>observe(chain,rpc,read,files)))
  const {packages,height}=views[0]
  check(views.every(v=>Math.abs(v.height-height)<=2 && JSON.stringify(v.packages)===JSON.stringify(packages)),
    'RPC disagreement')
  return {chain,height,creator,paths,packages}
}

export function simulation({chain,packages},target) {
  check(Object.hasOwn(networks,chain) && modules.includes(target),'Unknown network or target')
  const active=p=>p.status==='live' && !p.pending
  check(packages[target].status==='absent' && !packages[target].pending,'Already submitted. Do not resubmit.')
  if(target==='seal')check(active(packages.realm) && packages.realm.creator===creator && active(packages.grc20),
    'RevealCheck and GRC20 must both be live on this chain')
  return ['gnokey maketx addpkg -simulate only','-chainid',chain,'-remote',networks[chain][0]+':443',
    '-pkgpath',paths[target],'-pkgdir','./'+chain+'/'+target,
    '-gas-wanted 50000000 -gas-fee 100000ugnot -max-deposit 5000000ugnot',creator].join(' ')
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const [mode,arg,target,...extra]=process.argv.slice(2)
    check(!extra.length && arg && (mode==='check'?modules.includes(target):!target),
      'Usage: build NEW_DIRECTORY | status CHAIN | check CHAIN realm|seal')
    if(mode==='build')console.log(JSON.stringify(build(arg),null,2))
    else {
      check(['status','check'].includes(mode),'Unknown command')
      const result=await inspect(root,arg)
      console.log(JSON.stringify(result,null,2))
      if(mode==='check')console.log(simulation(result,target))
    }
  } catch(e) {console.error(e.message);process.exitCode=1}
}
