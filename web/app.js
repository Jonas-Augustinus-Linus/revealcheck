import {REALM, FORMAT, prepare, inspect, canonical, sha, compare, hex, address, pollId, parseProof} from '../docs/core.js'
import {lookup,deployment} from '../docs/network.js'
import {voter, samples, proofs, archived} from '../docs/samples.js'

const $ = id => document.getElementById(id)
const params = new URLSearchParams(location.search)
import english from './messages.en.json'
const offline=__OFFLINE__
const locales=__TRANSLATIONS__
let language='en', strings=english
const t=key=>strings[key]??english[key]
async function translate(code) {
  if(!['en','fr','de','es','ko'].includes(code)) code='en'
  $('lang').disabled=true
  try{
    const path='./lang-'+code+'.js?v='+__REVISION__
    strings=code==='en'?english:__OFFLINE__?locales[code]:(await import(path)).default
    language=code
    $('warning').textContent=''
  }catch{
    $('warning').textContent=t('loadError')
  }finally{
    $('lang').value=language
    $('lang').disabled=false
  }
}
const ONYX='onyx-1', MAIN='gnoland-1'
let chain=ONYX, sampleHash=''
const gnoweb=()=>chain===MAIN?'https://'+REALM:'https://onyx.testnets.'+REALM
const liveRoute=()=>chain===MAIN?'mainnet':'onyx'
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const cut = h => h.slice(0,10)+'…'+h.slice(-8)
const art = {
  check:'M5 12l4 4L19 6', lock:'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  book:'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-4-2-10 1v14',
  arrow:'M4 12h16m-6-6 6 6-6 6', file:'M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 4h4',
  more:'M9 6l6 6-6 6', cross:'M6 6l12 12M18 6 6 18', down:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  up:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6', info:'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20M12 11v5m0-9v.2',
  copy:'M9 8h11v13H9zM5 16H3V3h11v2', cube:'M12 2 2 7v10l10 5 10-5V7L12 2M2 7l10 5 10-5m-10 5v10',
  no:'M5 12h14', shield:'M12 2 4 5v7q0 6 8 10 8-4 8-10V5zM8 12l3 3 5-6', clock:'M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20M12 7v5l3 2',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20',
  sliders:'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M18 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  video:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
  files:'M7 2h8l5 5v12H7zM15 2v6h5M3 6v16h13',
  play:'M6 4v16l13-8z', error:'M12 3 1 21h22L12 3M12 9v4m0 4v.1'
}
const icon = (k,n=18) => '<svg aria-hidden="true" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+art[k]+'"/></svg>'
let mode='demo', scenario=1, rows=[], ref=null, epoch=0, expiry
const fixtures = [], archiveRows = [], checkpoints = []
let checkpoint = 0, draftRecord = null
const repo='https://github.com/Jonas-Augustinus-Linus/revealcheck'
const names = () => ({
  match:t('matches'), different:t('noMatch'), other:t('otherBallot'),
  unknown:t('unconfirmed'), corrupt:t('hashError'),invalid:t('unsupported')
})
function reason(kind) {
  return ({
    match:t('theRecomputedHashEqualsThe'),
    different:t('theFileChecksOutInternally'),
    other:t('theNetworkBallotOrVoter'),
    unknown:t('noConfirmedReferenceKeepAll'),
    corrupt:t('theContentsDifferFromThe'),
    invalid:t('useOneValidBackupPer')
  })[kind]
}

function dialog(title,body) {
  $('content').innerHTML='<div class="heading"><h2 id="dialogTitle">'+title+'</h2><button id="close" aria-label="'+t('close')+'" class="square">'+icon('cross')+'</button></div>'+body
  $('close').onclick=()=>$('dialog').close()
  $('dialog').showModal()
}
$('dialog').onclose=()=>{
  $('content').querySelector('video')?.pause()
  $('content').textContent=''
  $('dialog').classList.remove('cinema')
}
$('watch').onclick=()=>{
  $('dialog').classList.add('cinema')
  dialog(t('revealcheckWalkthrough'),'<video controls autoplay playsinline src="demo'+(language==='en'?'':'-'+language)+'.mp4?v=5" aria-label="'+t('walkthroughCaptions')+'"></video>')
}
function guide() {
  dialog(t('howVerificationWorks'),`
  <h3>${t('step1FindYourPublicRecord')}</h3>
  <p>${t('eachSuccessfulReplacementChangesThe')}</p>
  <h3>${t('step2CompareFilesOnThis')}</h3>
  <p>${t('revealcheckJSONChapterVoteTXT')}</p>
  <h3>${t('step3CheckTheRevealWindow')}</h3>
  <p>${t('yourBrowserRecalculatesTheCommitment')}</p>
  <p>${t('noUploadsOrSavedHistory')}</p>
  <a class="link" href="https://github.com/Jonas-Augustinus-Linus/revealcheck#readme" target="_blank" rel="noreferrer">${t('readTheTechnicalGuide')} ↗</a>`)
}
$('help').onclick=$('explain').onclick=guide
$('lang').onchange=async()=>{
  await translate($('lang').value)
  restoreView(true)
}
// A network change keeps files in memory but never carries over a live verdict or an unsigned draft.
function selectedRoute() {
  const source=$('source')?.value
  return source && source!=='rc'?source:liveRoute()
}
function restoreView(keepDraft) {
  const route=mode==='verify' && !$('chainBox').hidden?selectedRoute():mode
  const board=$('boardId')?{id:$('boardId').value,org:$('boardOrg')?.value}:null
  const example=sampleHash
  const list=rows, saved=draftRecord
  const poll=$('poll')?.value, who=$('who')?.value, choice=$('choice')?.value, hash=$('hash')?.value
  show(route,board)
  if(poll!==undefined) {
    $('poll').value=poll
    $('who').value=who
  }
  if(mode==='verify'){
    rows=list
    sampleHash=example
    $('hash').value=hash
    if(route==='verify') $('hash').oninput()
    else renderFiles()
  }else if(mode==='new'){
    $('choice').value=choice
    if(keepDraft && saved && saved.chain===chain) showDraft(saved,false)
  }
}
function save(name,file) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)+'\n'],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
function copyButton(id) {
  return '<button class="square" id="'+id+'" aria-label="'+t('copyHash')+'">'+icon('copy',16)+'</button>'
}
function bindCopy(id,value) {
  const btn=$(id)
  btn.onclick=async()=>{
    try {await navigator.clipboard.writeText(value);btn.innerHTML=icon('check');setTimeout(()=>btn.innerHTML=icon('copy',16),1400)}
    catch {
      dialog(t('copyThePublicHash'),'<p>'+t('selectThisHashToCopy')+'</p><code class="full selectable">'+escape(value)+'</code>')
    }
  }
}
function fingerprint(hash) {
  if (!hash) return ''
  const bars=Array.from(hash,(v,i)=>{
    const h=5+parseInt(v,16)*1.4
    return '<rect x="'+i*4+'" y="'+(15-h/2)+'" width="2.1" height="'+h+'" rx="1"/>'
  })
  return '<svg class="fingerprint" viewBox="0 0 256 30" aria-hidden="true" preserveAspectRatio="none">'+bars.join('')+'</svg>'
}
function invalidate() {
  epoch++
  clearTimeout(expiry)
  document.onvisibilitychange=null
  ref=null
}
// Only the active view and language go into links. Never store a file or account in navigation.
function setView(view) {
  const url=new URL(location)
  url.search=''
  url.hash=''
  url.searchParams.set('lang',language)
  if(view!=='demo') url.searchParams.set('view',view)
  if(view==='new' && chain===MAIN)url.searchParams.set('chain',chain)
  if(!offline && location.protocol!=='file:' && url.href!==location.href) history.replaceState(null,'',url)
  document.querySelector('.brand').href=offline?'#':'?lang='+language
  document.querySelector('.brand').onclick=e=>{e.preventDefault();navigate('demo')}
}
function navigate(next) {
  show(next)
  $('headline').focus({preventScroll:true})
  window.scrollTo(0,0)
}
function show(next,savedBoard) {
  invalidate()
  if($('dialog').open)$('dialog').close()
  sampleHash=''
  if(next==='mainnet')chain=MAIN
  if(next==='onyx')chain=ONYX
  const partner=next==='chapter'||next==='hushbid'
  mode=partner||next===liveRoute()?'verify':next
  setView(next)
  draftRecord=null
  rows=[]
  const demo=mode==='demo', check=mode==='verify'
  document.documentElement.lang=language
  $('help').innerHTML=icon('book',17)+t('guide')
  document.body.dataset.view=mode
  document.title='RevealCheck · '+t('sealedBallotVerifier')
  $('lang').setAttribute('aria-label',t('language'))
  $('use').disabled=$('watch').disabled=false
  if(!offline && $('seal'))$('seal').href='seal.html?lang='+(language==='ko'?'ko':'en')
  $('offline').hidden=$('watch').hidden=offline
  $('offline').innerHTML=icon('down',16)+t('offlineDownload')
  $('tabs').setAttribute('aria-label', t('tools'))
  $('tabs').innerHTML=[['demo',t('demo')],['verify',t('verifyFiles')],['new',t('newBallot')],['replay',t('gnoReplay')]].map(([k,label])=>'<button data-mode="'+k+'" aria-pressed="'+(k===mode)+'">'+label+'</button>').join('')
  $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(mode!==b.dataset.mode)navigate(b.dataset.mode)})
  $('kicker').innerHTML=icon('shield',18)+t('gnoLandSealedBallots')
  $('actions').hidden=!demo
  $('use').innerHTML=t('verifyMyFiles')+icon('arrow',20)
  $('watch').innerHTML=icon('video',19)+t('watchDemo')
  $('watch').title=t('walkthroughCaptions')
  $('use').onclick=()=>navigate('verify')
  $('headline').textContent=demo?t('whichBackupMatches'):check?t('verifyYourBackups'):t('prepareASealedVote')
  $('subhead').textContent=demo?t('youChangedYourVoteFind'):check?t('comparePrivateFilesWithA'):t('saveAPrivateBackupBefore')
  $('privacy').innerHTML=icon('lock',15)+t(offline?'offline':'filesStayOnYourDevice')
  $('explain').innerHTML=t('howItWorks')+icon('more',14)
  if(demo) demoView()
  else if(mode==='replay'){
    $('kicker').innerHTML=icon('cube',18)+t('signedLocalRunGnodev')
    $('headline').textContent=t('replayAVote')
    $('subhead').textContent=t('stepThroughThreeSavedBlocks')
    replayView()
  } else if(check) {
    verifyView(savedBoard)
    if(!offline && (partner || next===liveRoute())) {
      if(partner)$('source').value=next
      $('live').click()
    }
  } else createView()
}

function demoView() {
  rows=fixtures
  ref=scenario===2?null:{hash:fixtures[scenario].file.hash,context:fixtures[0].file.context}
  $('panel').innerHTML=`
  <div class="scenario"><b id="choose">${icon('sliders',19)}${t('tryAScenario')}</b><div role="group" aria-labelledby="choose" class="pills">
    ${[t('updateCancelled'),t('voteUpdated'),t('recordUnavailable')].map((txt,i)=>'<button aria-pressed="'+(i===scenario)+'" data-i="'+i+'">'+txt+'</button>').join('')}
  </div></div>
  <div class="grid">
  <section class="record card">
    <div class="heading"><h2>${icon('cube',22)}${t('publicRecord')}</h2><span class="example">${t('simulation')}</span></div>
    <div class="question">
    <div class="eyebrow">${t('poll01')}</div>
    <h3>${t('extendLibraryHours')}</h3>
    <div class="voter">${t('voter')} <code>${cut(voter)}</code></div>
    </div>
    <div class="stamp">
    <div class="heading"><span>${t('currentCommitment')}</span><b>${ref?'R0'+(scenario+1):'—'}</b></div>
    ${ref?fingerprint(ref.hash)+'<div class="heading"><code>'+cut(ref.hash)+'</code>'+copyButton('copy')+'</div>':'<p>'+reason('unknown')+'</p>'}
    </div>
  </section>
  <section class="card results"><div class="heading"><h2>${icon('files',22)}${t('backupFiles')} <small>2</small></h2><button class="link" id="download">${icon('down',16)}${t('samples')}</button></div>
  <div id="list" aria-live="polite"></div>
  <div class="summary" role="status"><span>${icon(ref?'check':'clock',16)}</span><div>${[
    t('useABWasSaved'),
    t('useBYourSecondVote'),
    t('keepBothThereIsNo')
  ][scenario]}</div></div></section></div>
  <div class="bottom"><p>${icon('info',16)}${t('tryAnotherScenarioOrStep')}</p><button class="link" id="openReplay">${t('openReplay')}${icon('arrow',16)}</button></div>`
  $('openReplay').onclick=()=>navigate('replay')
  document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{scenario=Number(b.dataset.i);demoView();document.querySelector('[data-i="'+scenario+'"]').focus({preventScroll:true})})
  if (ref) bindCopy('copy',ref.hash)
  bindSamples()
  renderFiles()
}

function bindSamples() {
  $('download').onclick=()=>{
    dialog(t('publicPracticeFiles'),'<p>'+t('theseArePublicExamplesNever')+'</p>'+rows.map((r,i)=>'<button data-save="'+i+'" class="secondary">'+icon('down')+r.name+'</button>').join(' ')+(ref?.hash?'<button id="tryPair" class="primary">'+t('compareTheseFiles')+icon('arrow')+'</button>':''))
    if($('tryPair')) $('tryPair').onclick=()=>practicePair(rows,ref.hash)
    document.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>{const r=rows[b.dataset.save];save(r.name,r.demo)})
  }
}

function practicePair(pair,hash) {
  if($('dialog').open) $('dialog').close()
  navigate('verify')
  rows=pair.map(({file,name})=>({file,name,example:true}))
  sampleHash=hash
  $('hash').value=hash
  $('hash').oninput()
}

function replayView() {
  rows=archiveRows
  ref=checkpoints[checkpoint]
  const steps=[t('firstVote'),t('replacement'),t('reveal')]
  const notes=[
    t('aMatchesTheVoterFirst'),
    t('bMatchesTheSecondSignature'),
    t('bWasRevealedItStill')
  ]
  $('panel').innerHTML=`
    <div class="timeline" role="group" aria-label="${t('savedBlocks')}">
      ${checkpoints.map((item,i)=>`<button data-block="${item.height}" aria-pressed="${i===checkpoint}">
        <span>${icon(['file','arrow','check'][i],19)}</span><span>${steps[i]}<small>${t('block')} #${item.height}</small></span>
      </button>`).join('')}
    </div>
    <div class="grid replay">
      <section class="record card">
        <div class="heading"><h2>${icon('cube',22)}${t('localChain')}</h2><span class="example">dev · #${ref.height}</span></div>
        <div class="question">
          <div class="eyebrow">${t('poll01')}</div>
          <h3>${t('extendLibraryHours')}</h3>
          <div class="voter">${t('voter')} <code>${cut(voter)}</code></div>
        </div>
        <div class="stamp">
          <div class="heading"><span>${t('recordedCommitment')}</span><b>R0${ref.revision}</b></div>
          ${fingerprint(ref.hash)}
          <div class="heading"><code>${cut(ref.hash)}</code>${copyButton('copy')}</div>
        </div>
      </section>
      <section class="card results">
        <div class="heading"><h2>${icon('files',22)}${t('backupFiles')} <small>2</small></h2>
        <button class="link" id="download">${icon('down',16)}${t('samples')}</button></div>
        <div id="list"></div><div class="summary" role="status"><span>${icon('check',16)}</span>${notes[checkpoint]}</div>
      </section>
    </div>
    <div class="replay-footer">
      <a class="link" target="_blank" rel="noreferrer" href="${repo}/tree/main/examples/gnodev">${t('viewOriginalReceipts')} ↗</a>
      <button class="primary" id="comparePair">${t('verifyTheseFiles')}${icon('arrow')}</button>
    </div>`
  document.querySelectorAll('[data-block]').forEach((b,i)=>b.onclick=()=>{
    checkpoint=i
    replayView()
    document.querySelector('[data-block="'+ref.height+'"]').focus({preventScroll:true})
  })
  $('comparePair').onclick=()=>practicePair(rows,ref.hash)
  bindCopy('copy',ref.hash)
  bindSamples()
  renderFiles()
}

function leavePractice() {
  if(sampleHash && $('hash').value===sampleHash) {
    $('hash').value=''
    if(!$('manualBox').hidden) {
      invalidate()
      $('notice').textContent=''
    }
  }
  sampleHash=''
}
function renderFiles() {
  const list=$('list')
  list.innerHTML=rows.map(({file,name},i)=>{
    const k=compare(file,ref)
    return `<button class="file ${k}" data-file="${i}"><span class="paper"><svg width="32" height="38" viewBox="0 0 32 38" aria-hidden="true"><path fill="currentColor" d="M6 1h13l11 11v20c0 3-2 5-5 5H6c-3 0-5-2-5-5V6c0-3 2-5 5-5Z"/><path fill="white" opacity=".55" d="M19 1v7q0 4 4 4h7Z"/><path stroke="white" stroke-width="2.5" stroke-linecap="round" d="M9 20h13m-13 6h8"/></svg></span><span class="file-info"><b>${escape(name)}</b><code>${file?cut(file.hash):'—'}</code></span>${file?fingerprint(file.hash):'<span class="fingerprint"></span>'}
    <span class="status">${icon(({match:'check',unknown:'clock',different:'cross'})[k]||'error',15)}${names()[k]}</span>${icon('more',16)}</button>`
  }).join('')
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const {file,name}=rows[b.dataset.file]
    const k=compare(file,ref)
    const row=ref?.lookup?ref.lookup(file):ref
    dialog(escape(name),`<h3>${names()[k]}</h3><p>${reason(k)}</p>
    ${file?'<p>'+escape(file.format)+' · SHA-256</p><code class="full">'+file.hash+'</code>':''}
    ${row?.hash?'<p>'+t('reference')+(row.opened?' · '+t('alreadyRevealed'):'')+'</p><code class="full">'+row.hash+'</code>':''}
    ${mode==='verify'?'<button class="link remove" id="remove">'+icon('cross',16)+t('remove')+'</button>':''}`)
    if($('remove')) $('remove').onclick=()=>{
      rows.splice(Number(b.dataset.file),1)
      if(!rows.length)leavePractice()
      $('dialog').close()
      $('fileError').textContent=''
      renderFiles()
      $('drop').focus()
    }
  })
  if(mode==='verify'){
    $('count').textContent=rows.length
    $('clear').hidden=!rows.length
    $('practice').hidden=!!rows.length
    const matched=rows.filter(x=>compare(x.file,ref)==='match')
    const count=matched.length
    const confirmed=ref?.hash || ref?.lookup
    const message=!confirmed?reason('unknown'):!count?t('keep'):ref.lookup?
      (matched.every(r=>ref.lookup(r.file).opened)?ref.labels.opened:ref.labels.check):ref.opened?t('isOpened'):
      ({voting:t('waitVote'),reveal:t('canReveal'),closed:t('ended')})[ref.phase]||t('checkWindow')
    const prefix=rows.some(r=>r.example)?t('sampleTag')+' · ':''
    $('outcome').textContent=rows.length?prefix+(confirmed?t('matchingFilesCount').replace('{count}',count)+'. ':'')+message:''
  }
}

function networkSelect() {
  if(offline) return ''
  return `<select id="network" aria-label="${t('network')}" autocomplete="off">
    <option value="${ONYX}">${t('onyxTestnet')} · ${ONYX}</option>
    <option value="${MAIN}">${t('mainnet')} · ${MAIN}</option>
  </select>`
}
function statusBox() {
  return `<div class="deploy"><button class="link" id="checkPackage">${icon('cube',15)}${t(chain===MAIN?'checkMain':'checkOnyxActivation')}</button><div id="deployStatus" role="status"></div><button class="link" id="tryReplay" hidden>${t('gnoReplay')}${icon('arrow',15)}</button><a class="link" id="registry" hidden href="https://gpas.latest.testnets.gno.land/?path=${REALM}" target="_blank" rel="noreferrer">${t('viewGPASStatus')} ↗</a></div>`
}
function bindStatus() {
  const btn=$('checkPackage'), result=$('deployStatus')
  if(offline){
    btn.hidden=true
    result.textContent=t('localOnly')
    if($('live')) $('live').hidden=true
    return
  }
  $('network').value=chain
  $('network').onchange=()=>{
    chain=$('network').value===MAIN?MAIN:ONYX
    restoreView(false)
  }
  const registry=$('registry')
  const main=chain===MAIN
  let statusTimer
  const make=$('make')
  function allowDraft(active){
    if(main && make) {
      make.disabled=!active || !!draftRecord
      $('mainGuard').hidden=active
    }
  }
  allowDraft(false)
  const links=Array.from(document.querySelectorAll('.realm-action'))
  const fallback=$('tryReplay')
  fallback.onclick=()=>navigate('replay')
  btn.onclick=async()=>{
    btn.disabled=true
    clearTimeout(statusTimer)
    allowDraft(false)
    registry.hidden=true
    fallback.hidden=true
    links.forEach(a=>a.hidden=true)
    result.textContent=t('readingThePackageRegistry')
    try {
      const info=await deployment(fetch,chain)
      if(btn!==$('checkPackage'))return
      const absent=info.status==='absent', active=!absent && !info.pending
      allowDraft(active)
      if(active)statusTimer=setTimeout(()=>{
        if(btn!==$('checkPackage'))return
        allowDraft(false)
        links.forEach(a=>a.hidden=true)
        result.textContent=t('expired')
      },60000)
      links.forEach(a=>a.hidden=!active)
      fallback.hidden=active
      result.textContent=t(absent?'absent':active?'enabledCheckTheCurrentPoll':'awaitingApprovalYouCanCheck')
    }catch{fallback.hidden=false;result.textContent=t('unableToConfirmActivation')}
    finally{btn.disabled=false;registry.hidden=main}
  }
}
function contextInputs() {
  return `<label>${t('pollNumber')}<input id="poll" autocomplete="off" type="number" required min="1" step="1" placeholder="1"></label>
  <label>${t('publicVoterAddress')}<input id="who" autocomplete="off" required spellcheck="false" placeholder="g1…" autocapitalize="off"></label>`
}
function values() {
  const poll=Number($('poll').value), voter=$('who').value.trim()
  const badPoll=!pollId(poll) || !/^[1-9][0-9]*$/.test($('poll').value)
  if(badPoll || !address(voter)) {
    $(badPoll?'poll':'who').focus()
    $('notice').textContent=badPoll?t('enterAPositiveWholePoll'):t('checkYourGnoAddressFor')
    return null
  }
  return {poll,voter}
}
function verifyView(savedBoard) {
  $('panel').innerHTML=`<div class="grid work">
  <section class="card">
    <h2>${icon('cube',21)}${t('publicReference')}</h2>
    <div class="pills"><button id="manual" aria-pressed="true">${t('pasteHash')}</button><button id="live" aria-pressed="false">${t('readOnyx')}</button></div>
    <div id="manualBox">
    <label>${t('commitmentFromYourVotingApp')}
    <textarea rows="3" id="hash" spellcheck="false" autocomplete="off" placeholder="${t('step64HexadecimalCharacters')}"></textarea></label>
    <p class="hint">${t('useATrustedRecordFor')}</p>
    <button class="link" id="practice">${icon('play',15)}${t('loadTheExamplePair')}</button>
    </div>
    <div id="chainBox" hidden>
    <label>${t('app')}<select id="source" autocomplete="off">
      <option value="rc">RevealCheck</option>
      <option value="chapter">Chapter v2 · Onyx</option>
      <option value="hushbid">Hushbid House v1 · Onyx</option>
    </select></label>
    <div id="board" hidden></div>
    <div id="native">${networkSelect()}${statusBox()}${contextInputs()}
    <p class="hint">${t('onlyThePublicAddressAnd')}</p>
    <button id="read" class="primary">${t('readCommitment')}${icon('arrow')}</button>
    <p><a href="${gnoweb()}" hidden target="_blank" rel="noreferrer" class="link realm-action">Gnoweb ↗</a></p></div></div>
    <div id="notice" role="status"></div>
  </section>
  <section class="card results"><div class="heading"><h2>${icon('files',22)}${t('backupFiles')} <small id="count">0</small></h2><button id="clear" class="link" hidden>${t('clearAll')}</button></div>
  <input type="file" id="input" multiple hidden accept=".json,.txt">
  <button id="drop"><span class="upload">${icon('up',25)}</span><b>${t('chooseFilesOrDropThem')}</b><span>RevealCheck JSON · Chapter TXT · Hushbid JSON</span></button>
  <div class="hint">${t('upTo20Files64')}</div>
  <p role="alert" id="fileError"></p><div id="list"></div><div role="status" id="outcome"></div>
  </section></div>`
  bindStatus()
  function reset() {
    invalidate()
    $('notice').textContent=''
    $('read').disabled=false
    if($('readBoard'))$('readBoard').disabled=false
    renderFiles()
  }
  async function chooseSource(){
    reset()
    const app=$('source').value, board=$('board')
    const native=app==='rc'
    setView(selectedRoute())
    $('native').hidden=!native
    board.hidden=native
    board.replaceChildren()
    if(native || offline)return
    const token=epoch
    board.textContent=t('checking')
    try {
      const path=__BOARDS__
      const {mount}=await import(path)
      if(token!==epoch)return
      mount(board,app,language,savedBoard,reset,request)
      savedBoard=null
    }catch{
      if(token===epoch)board.textContent=t('loadError')
    }
  }
  $('source').onchange=()=>{savedBoard=null;chooseSource()}
  ;['manual','live'].forEach(k=>$(k).onclick=()=>{
    const m=k==='manual'
    setView(m?'verify':selectedRoute())
    $('manualBox').hidden=!m
    $('chainBox').hidden=m
    $('manual').setAttribute('aria-pressed',m)
    $('live').setAttribute('aria-pressed',!m)
    if(m) $('hash').oninput()
    else chooseSource()
  })
  $('hash').oninput=()=>{
    if($('manualBox').hidden) return
    invalidate()
    const hash=$('hash').value.trim().toLowerCase()
    if($('hash').value!==sampleHash)sampleHash=''
    if(hex(hash)) ref={hash}
    $('notice').textContent=hash&&!ref?t('aSHA256HashHas'):ref?t('manualReferenceNotCheckedOn'):''
    renderFiles()
  }
  $('practice').onclick=()=>{
    if(rows.length)return
    sampleHash=fixtures[1].file.hash
    $('hash').value=sampleHash
    rows=fixtures.map(({name,file})=>({name,file,example:true}))
    $('hash').oninput()
  }
  $('poll').oninput=$('who').oninput=reset
  $('read').onclick=()=>{
    reset()
    const v=values()
    if(!v)return
    request($('read'),()=>lookup(v.poll,v.voter,fetch,chain),t('noReliableRecordCheckThe'),result=>{
      const status=result.opened?t('alreadyRevealed'):({voting:t('votingOpen'),reveal:t('revealOpen'),closed:t('closed')})[result.phase]
      return '<b>'+status+'</b> · #'+result.height+' · R'+result.revision+' · '+result.providers+' RPC'+
        (result.hash?'<code class="full">'+result.hash+'</code>':'<p>'+t('noCommitmentForThisVoter')+'</p>')
    })
  }
  // All online sources share invalidation, late-response handling and expiry.
  async function request(button,query,failure,describe){
    reset()
    const token=epoch
    button.disabled=true
    $('notice').textContent=t('readingOnyx')
    try {
      const result=await query()
      if(token!==epoch)return
      if($('remove'))$('dialog').close()
      $('notice').innerHTML=describe(result)
      ref=result
      const deadline=Date.now()+60000
      const expire=()=>{
        if(token!==epoch || Date.now()<deadline)return
        if($('remove')) $('dialog').close()
        reset()
        $('notice').textContent=t('expired')
      }
      expiry=setTimeout(expire,60000)
      document.onvisibilitychange=expire
    } catch {
      if(token!==epoch)return
      $('notice').textContent=failure
      const fallback=document.createElement('button')
      fallback.id='manualFallback'
      fallback.className='link'
      fallback.textContent=t('pasteHash')+' →'
      fallback.onclick=()=>{
        $('hash').value=''
        $('manual').click()
        $('hash').focus()
      }
      $('notice').append(fallback)
    }
    button.disabled=false
    renderFiles()
  }
  let loadId=0
  async function load(files) {
    const group=[...files]
    if(!group.length)return
    if(group.length+rows.filter(r=>!r.example).length>20){$('fileError').textContent=t('limit20FilesClearThe');return}
    const token=loadId
    const list=$('list')
    $('fileError').textContent=''
    const results=await Promise.all(group.map(async item=>{
      return {file:await readBackup(item),name:item.name}
    }))
    if(token!==loadId || list!==$('list'))return
    if(rows.some(r=>r.example)){
      if($('remove'))$('dialog').close()
      leavePractice()
      rows=rows.filter(r=>!r.example)
    }
    if(rows.length+results.length>20){$('fileError').textContent=t('limit20Files');return}
    rows.push(...results);renderFiles()
  }
  $('drop').onclick=()=>$('input').click()
  $('input').onchange=()=>{load($('input').files);$('input').value=''}
  $('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('drag')}
  $('drop').ondragleave=()=>$('drop').classList.remove('drag')
  $('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');load(e.dataTransfer.files)}
  $('clear').onclick=()=>{loadId++;leavePractice();rows=[];$('fileError').textContent='';renderFiles()}
}
async function readBackup(item) {
  if(!item || item.size>65536) return
  try {
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await item.arrayBuffer())
    return await inspect(text)
  }catch{return undefined}
}

function showDraft(file,download=true) {
  draftRecord=file
  $('make').disabled=true
  const name='revealcheck-'+file.chain+'-'+file.poll+'-'+file.hash.slice(0,10)+'.json'
  const saveAgain=()=>save(name,file)
  const draft=$('draft')
  draft.innerHTML=`
    <div class="heading"><b>${t('publicHashUnsigned')} · ${file.chain}</b>${copyButton('draftCopy')}</div>
    <code class="full">${file.hash}</code>
    <div class="receipt-check">
      <b>${t('checkTheDownloadedCopy')}</b>
      <p>${t('selectTheJSONYouSaved')}</p>
      <input type="file" hidden accept=".json" id="receiptInput">
      <div class="receipt-actions"><button class="secondary" id="verifyReceipt">${icon('file',17)}${t('checkFile')}</button>
      <button id="again" class="link">${t('saveAgain')}${icon('down',16)}</button></div>
      <p id="receiptResult" role="status"></p>
      <button id="compareOnyx" hidden class="link">${t(chain===MAIN?'compareMain':'compareWithOnyxAfterSigning')}${icon('arrow',16)}</button>
    </div>`
  $('again').onclick=saveAgain
  bindCopy('draftCopy',file.hash)
  const input=$('receiptInput'), result=$('receiptResult'), next=$('compareOnyx')
  const context={chain:file.chain,realm:file.realm,poll:file.poll,voter:file.voter}
  let attempt=0
  $('verifyReceipt').onclick=()=>input.click()
  input.onchange=async()=>{
    const item=input.files[0]
    if(!item)return
    input.value=''
    const id=++attempt
    next.hidden=true
    result.dataset.state='reading'
    result.textContent=t('checking')
    const selectedName=item.name
    const opened=await readBackup(item)
    if(id!==attempt || input!==$('receiptInput')) return
    const state=compare(opened,{hash:file.hash,context})
    result.dataset.state=state
    result.textContent=state==='match'
      ? t('verifiedOnThisDeviceKeep')
      : state==='different' || state==='other'
        ? t('differentBackupCheckTheFile')
        : reason(state)
    if(state==='match') {
      next.hidden=offline
      next.onclick=()=>{
        navigate(liveRoute())
        $('poll').value=context.poll
        $('who').value=context.voter
        rows=[{file:opened,name:selectedName}]
        renderFiles()
        $('read').focus()
      }
    }
  }
  if(!download) return
  saveAgain()
  if(matchMedia('(max-width:850px)').matches) draft.scrollIntoView({block:'start'})
}

function createView(){
  $('panel').innerHTML=`<div class="grid work">
  <section class="card">
    <h2>${icon('cube',22)}${offline?t('onyxTestnet'):networkSelect()}</h2>
    <p class="hint">${t('checkActivationAndFindAn')}</p>
    ${statusBox()}
    <p id="mainGuard" hidden>${t('mainGuard')}</p>
    ${contextInputs()}
    <label>${t('yourChoice')}<select id="choice" autocomplete="off"><option value="yes">${t('yes')}</option><option value="no">${t('no')}</option></select></label>
    <button id="make" class="primary">${icon('down')}${t('generateSaveBackup')}</button>
    <div id="notice" role="alert"></div>
  </section>
  <section class="card">
    <h2>${icon('shield',22)}${t('signAfterSaving')}</h2>
    <div id="draft" aria-live="polite"></div>
    <ol>
      <li>${t('checkTheDownloadedJSONIt')}</li>
      <li>${t('onGnowebCallCommitWith')}</li>
      <li>${t('verifyYourSavedFilesDuring')}</li>
    </ol>
    <a class="link realm-action" hidden href="${gnoweb()}" target="_blank" rel="noreferrer">${t('openRealmActions')} ↗</a>
  </section></div>`
  bindStatus()
  function clear(){invalidate();draftRecord=null;$('draft').textContent='';$('notice').textContent='';$('make').disabled=chain===MAIN && !$('mainGuard').hidden}
  $('poll').oninput=$('who').oninput=$('choice').onchange=clear
  $('make').onclick=async()=>{
    clear()
    const v=values()
    if(!v)return
    const token=epoch
    $('make').disabled=true
    try {
      const file=await prepare(chain,v.poll,v.voter,$('choice').value)
      if(token!==epoch || (chain===MAIN && !$('mainGuard').hidden))return
      showDraft(file)
    } catch {
      if(token!==epoch)return
      $('notice').textContent=t('useAnUpToDate')
      $('make').disabled=chain===MAIN && !$('mainGuard').hidden
    }
  }
}
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>e.preventDefault())
window.addEventListener('pagehide',()=>{invalidate();draftRecord=null;rows=[];$('dialog').close();$('panel').replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted){chain=ONYX;show('demo')}})
async function boot() {
  const ready=translate(params.get('lang'))
  for (const {name,choice,salt} of samples) {
    const demo={format:FORMAT,chain:'onyx-1',realm:REALM,poll:1,voter,choice,salt}
    demo.hash=await sha(canonical(demo))
    fixtures.push({name,demo,file:await inspect(JSON.stringify(demo))})
  }
  const context={chain:'dev',realm:REALM,poll:1,voter}
  for (const [i,demo] of archived.entries()) {
    archiveRows.push({name:i?'vote-B.json':'vote-A.json',demo,file:await inspect(JSON.stringify(demo))})
  }
  checkpoints.push(...proofs.map(proof=>parseProof(proof,context)))
  await ready
  const route=params.get('view')
  if(!offline && route==='new' && params.get('chain')===MAIN)chain=MAIN
  show(!offline && ['verify','onyx','mainnet','new','replay','chapter','hushbid'].includes(route)?route:'demo')
}
boot().catch(()=>{$('panel').textContent=t('useAModernBrowserWith')})
