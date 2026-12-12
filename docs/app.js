import {REALM, FORMAT, prepare, inspect, canonical, sha, compare, hex, address, pollId} from './core.js'
import {lookup,packageStatus} from './network.js?v=2'
import {voter, samples} from './samples.js'

const $ = id => document.getElementById(id)
const params = new URLSearchParams(location.search)
let ko = (params.get('lang') || navigator.language).startsWith('ko')
const t = (en, kr) => ko ? kr : en
const gnoweb = 'https://onyx.testnets.gno.land/' + REALM.slice('gno.land/'.length)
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
const fixtures = []
const names = () => ({
  match:t('Matches','일치'), different:t('No match','불일치'), other:t('Other ballot','다른 투표'),
  unknown:t('Unconfirmed','확인 보류'), corrupt:t('Hash error','파일 손상'),invalid:t('Unsupported','형식 오류')
})
function reason(kind) {
  return ({
    match:t('The recomputed hash equals the reference. This alone does not guarantee a successful reveal.','계산한 해시가 기준값과 같습니다. 공개 기간과 서명 지갑을 별도로 확인하세요.'),
    different:t('The file checks out internally, but its hash differs from the reference. Keep it until the result is confirmed.','파일 자체의 해시는 유효하지만 기준값과 다릅니다. 결과가 확정될 때까지 보관하세요.'),
    other:t('The network, ballot or voter differs from the public record.','네트워크, 투표 번호 또는 투표자 주소가 다릅니다.'),
    unknown:t('No confirmed reference. Keep all files and check again.','기준값을 확인하지 못했습니다. 파일을 모두 보관하고 다시 조회하세요.'),
    corrupt:t('The contents differ from the hash saved in this file. Check the original source.','파일의 내용과 저장된 해시가 다릅니다. 원본을 다시 확인하세요.'),
    invalid:t('Use one valid backup per file, up to 64 KiB. No wallet keys or recovery phrases.','파일당 64 KiB 이하의 백업 하나를 사용하세요. 지갑 키나 복구 문구는 사용하지 마세요.')
  })[kind]
}

function dialog(title,body) {
  $('content').innerHTML='<div class="heading"><h2 id="dialogTitle">'+title+'</h2><button id="close" aria-label="'+t('Close','닫기')+'" class="square">'+icon('cross')+'</button></div>'+body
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
  dialog(t('RevealCheck walkthrough','RevealCheck 사용 영상'),'<video controls autoplay playsinline src="demo.mp4?v=2" aria-label="'+t('Walkthrough with English captions','영어 자막이 있는 사용 영상')+'"></video>')
}
function guide() {
  dialog(t('How verification works','검증 방법'),`
  <h3>${t('1. Find your public record','1. 공개된 기록을 확인하세요')}</h3>
  <p>${t('Each successful replacement changes the hash on Gno. File dates can be misleading. Read the public record by poll and voter or paste a trusted SHA-256 commitment.','투표가 바뀌면 Gno에 등록된 해시도 바뀝니다. 파일 저장 시각은 믿을 수 없습니다. 투표 번호와 지갑 주소로 조회하거나 확인한 SHA-256 기준값을 붙여 넣으세요.')}</p>
  <h3>${t('2. Compare files on this device','2. 이 기기에서 파일을 대조하세요')}</h3>
  <p>${t('RevealCheck JSON, Chapter vote TXT and single Hushbid JSON receipts are supported. External formats use a manual reference. Never select a wallet backup or seed phrase.','RevealCheck JSON, Chapter 투표 TXT, Hushbid 단일 입찰 JSON을 지원합니다. 외부 형식은 기준값 직접 입력을 이용하세요. 지갑 백업이나 복구 문구를 입력하지 마세요.')}</p>
  <h3>${t('3. Check the reveal window','3. 공개 기간을 확인하세요')}</h3>
  <p>${t('Your browser recalculates the commitment locally. Only a matching backup contains the right opening for that hash. The original app must still accept your wallet and timing. Revealing makes the choice and salt public.','브라우저가 파일의 내용으로 해시를 다시 계산합니다. 일치하는 백업을 찾으면 원래 앱에서 지갑과 공개 기간을 확인하세요. 실제 공개를 실행하면 선택과 비밀값이 공개됩니다.')}</p>
  <p>${t('No uploads or saved history. A live read sends only your entered address and poll ID to Onyx RPCs. An RPC response is a snapshot, not a cryptographic proof.','파일 업로드와 기록 저장은 하지 않습니다. 실시간 조회 시 입력한 공개 주소와 투표 번호만 Onyx에 전송합니다. 응답은 조회 시점의 기록이며 암호학적 증명은 아닙니다.')}</p>
  <a class="link" href="https://github.com/Jonas-Augustinus-Linus/revealcheck#readme" target="_blank" rel="noreferrer">${t('Read the technical guide','기술 문서 보기')} ↗</a>`)
}
$('help').onclick=$('explain').onclick=guide
$('lang').onclick=()=>{ko=!ko;const u=new URL(location);u.searchParams.set('lang',ko?'ko':'en');history.replaceState({},'',u);show(mode)}
function save(name,file) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)+'\n'],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
function copyButton(id) {
  return '<button class="square" id="'+id+'" aria-label="'+t('Copy hash','해시 복사')+'">'+icon('copy',16)+'</button>'
}
function bindCopy(id,value) {
  const btn=$(id)
  btn.onclick=async()=>{
    try {await navigator.clipboard.writeText(value);btn.innerHTML=icon('check');setTimeout(()=>btn.innerHTML=icon('copy',16),1400)}
    catch {btn.textContent=t('Select text','직접 선택')}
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
  ref=null
}
function show(next) {
  invalidate()
  mode=next
  rows=[]
  const demo=mode==='demo', check=mode==='verify'
  document.documentElement.lang=ko?'ko':'en'
  $('help').innerHTML=icon('book',17)+t('Guide','사용법')
  document.body.dataset.view=mode
  document.title='RevealCheck · '+t('Sealed ballot verifier','비밀투표 백업 검증')
  $('lang').innerHTML=icon('globe',16)+(ko?'EN':'한국어')
  $('lang').setAttribute('aria-label', t('한국어로 변경','Switch to English'))
  $('tabs').setAttribute('aria-label', t('Tools','메뉴'))
  $('tabs').innerHTML=[['demo',t('Demo','체험하기')],['verify',t('Verify files','파일 검증')],['new',t('New ballot','투표 준비')]].map(([k,label])=>'<button data-mode="'+k+'" aria-pressed="'+(k===mode)+'">'+label+'</button>').join('')
  $('tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(mode!==b.dataset.mode){show(b.dataset.mode);$('headline').focus({preventScroll:true})}})
  $('kicker').innerHTML=icon('shield',18)+t('Gno.land · Sealed ballots','Gno.land · 비밀투표')
  $('actions').hidden=!demo
  $('use').innerHTML=t('Verify my files','내 파일 검증하기')+icon('arrow',20)
  $('watch').innerHTML=icon('video',20)+t('Watch demo','시연 영상')
  $('use').onclick=()=>{show('verify');$('headline').focus({preventScroll:true});window.scrollTo(0,0)}
  $('headline').innerHTML=demo?t('Which backup <span>matches?</span>','어느 백업이 <span>맞을까요?</span>'):check?t('Verify your backups','내 백업 검증하기'):t('Prepare a sealed vote','비밀투표 준비하기')
  $('subhead').textContent=demo?t('You changed your vote. Find the right file before you reveal it.','투표를 바꾸고 남은 두 파일 중 최종 제출과 일치하는 백업을 찾으세요.'):check?t('Compare private files with a public commitment, right in your browser.','백업 파일을 공개된 해시와 내 브라우저 안에서 비교하세요.'):t('Save a private backup before signing your Onyx commitment.','Onyx에서 서명하기 전에 개인 백업 파일을 먼저 저장하세요.')
  $('privacy').innerHTML=icon('lock',15)+t('Files stay on your device','파일은 이 기기 안에서만 처리됩니다')
  $('explain').innerHTML=t('How it works','검증 원리')+icon('more',14)
  if(demo) demoView()
  else if(check) verifyView()
  else createView()
}

function demoView() {
  rows=fixtures
  ref=scenario===2?null:{hash:fixtures[scenario].file.hash,context:fixtures[0].file.context}
  $('panel').innerHTML=`
  <div class="scenario"><b id="choose">${icon('sliders',19)}${t('Try a scenario','상황 선택')}</b><div role="group" aria-labelledby="choose" class="pills">
    ${[t('Update cancelled','수정 취소'),t('Vote updated','수정 성공'),t('Record unavailable','조회 불가')].map((txt,i)=>'<button aria-pressed="'+(i===scenario)+'" data-i="'+i+'">'+txt+'</button>').join('')}
  </div></div>
  <div class="grid">
  <section class="record card">
    <div class="heading"><h2>${icon('cube',22)}${t('Public record','공개 기록')}</h2><span class="example">${t('Simulation','모의실험')}</span></div>
    <div class="question">
    <div class="eyebrow">${t('Poll 01','투표 01')}</div>
    <h3>${t('Extend library hours?','도서관 운영 시간을 연장할까요?')}</h3>
    <div class="voter">${t('Voter','투표자')} <code>${cut(voter)}</code></div>
    </div>
    <div class="stamp">
    <div class="heading"><span>${t('Current commitment','현재 등록된 해시')}</span><b>${ref?'R0'+(scenario+1):'—'}</b></div>
    ${ref?fingerprint(ref.hash)+'<div class="heading"><code>'+cut(ref.hash)+'</code>'+copyButton('copy')+'</div>':'<p>'+reason('unknown')+'</p>'}
    </div>
  </section>
  <section class="card results"><div class="heading"><h2>${icon('files',22)}${t('Backup files','백업 파일')} <small>2</small></h2><button class="link" id="download">${icon('down',16)}${t('Samples','예시 파일')}</button></div>
  <div id="list" aria-live="polite"></div>
  <div class="summary" role="status"><span>${icon(ref?'check':'clock',16)}</span><div>${[
    t('<strong>Use A.</strong> B was saved, but the signature was cancelled.','<strong>A가 맞습니다.</strong> B는 저장했지만 서명을 취소했습니다.'),
    t('<strong>Use B.</strong> Your second vote replaced the first one.','<strong>B가 맞습니다.</strong> 두 번째 투표가 첫 번째 표를 대체했습니다.'),
    t('<strong>Keep both.</strong> There is no current record to compare.','<strong>둘 다 보관하세요.</strong> 비교할 최신 기록을 확인할 수 없습니다.')
  ][scenario]}</div></div></section></div>
  <div class="bottom"><p>${icon('info',16)}${t('Try switching scenarios to see why file dates can mislead.','상황을 바꾸면서 저장 시각만으로 판단하면 안 되는 이유를 확인하세요.')}</p></div>`
  document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{scenario=Number(b.dataset.i);demoView();document.querySelector('[data-i="'+scenario+'"]').focus({preventScroll:true})})
  if (ref) bindCopy('copy',ref.hash)
  $('download').onclick=()=>{
    dialog(t('Public practice files','공개 연습 파일'),'<p>'+t('Use the current demo hash as the manual reference. These files contain public example values.','체험 화면의 해시를 기준값으로 복사해 검증하세요. 공개된 예시 값만 들어 있습니다.')+'</p>'+rows.map((r,i)=>'<button data-save="'+i+'" class="secondary">'+icon('down')+r.name+'</button>').join(' '))
    document.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>{const r=rows[b.dataset.save];save(r.name,r.demo)})
  }
  renderFiles()
}
function renderFiles() {
  const list=$('list')
  list.innerHTML=rows.map(({file,name},i)=>{
    const k=compare(file,ref)
    return `<button class="file ${k}" data-file="${i}"><span class="paper"><svg width="32" height="38" viewBox="0 0 32 38" aria-hidden="true"><path fill="currentColor" d="M6 1h13l11 11v20c0 3-2 5-5 5H6c-3 0-5-2-5-5V6c0-3 2-5 5-5Z"/><path fill="white" opacity=".55" d="M19 1v7q0 4 4 4h7Z"/><path stroke="white" stroke-width="2.5" stroke-linecap="round" d="M9 20h13m-13 6h8"/></svg></span><span class="file-info"><b>${escape(name)}</b><code>${file?cut(file.hash):'—'}</code></span>
    <span class="status">${icon(({match:'check',unknown:'clock',different:'cross'})[k]||'error',15)}${names()[k]}</span>${icon('more',16)}</button>`
  }).join('')
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const {file,name}=rows[b.dataset.file]
    const k=compare(file,ref)
    dialog(escape(name),`<h3>${names()[k]}</h3><p>${reason(k)}</p>
    ${file?'<p>'+escape(file.format)+' · SHA-256</p><code class="full">'+file.hash+'</code>':''}
    ${ref?.hash?'<p>'+t('Reference','기준값')+'</p><code class="full">'+ref.hash+'</code>':''}`)
  })
  if(mode==='verify'){
    $('count').textContent=rows.length
    $('clear').hidden=!rows.length
    $('practice').hidden=!!rows.length
    const count=rows.filter(x=>compare(x.file,ref)==='match').length
    $('outcome').textContent=!rows.length?'':ref?.hash?t(count+' matching file(s). Check the poll status before revealing.','일치하는 파일 '+count+'개. 공개 전 투표 상태를 확인하세요.'):reason('unknown')
  }
}

function statusBox() {
  return `<div class="deploy"><button class="link" id="checkPackage">${icon('cube',15)}${t('Check Onyx activation','Onyx 활성화 확인')}</button><div id="deployStatus" role="status"></div><a class="link" id="registry" hidden href="https://gpas.latest.testnets.gno.land/?path=${REALM}" target="_blank" rel="noreferrer">${t('View GPAS status','공식 승인 현황 보기')} ↗</a></div>`
}
function bindStatus() {
  const btn=$('checkPackage'), result=$('deployStatus')
  const registry=$('registry')
  btn.onclick=async()=>{
    btn.disabled=true
    registry.hidden=true
    result.textContent=t('Reading the package registry…','패키지 상태 조회 중…')
    try {
      const info=await packageStatus()
      result.textContent=info.pending?t('Awaiting approval. You can try sample files or paste a hash now.','활성화 승인 대기 중입니다. 지금은 예시 파일 또는 직접 입력으로 검증하세요.'):t('Enabled. Check the current poll before voting.','활성화되었습니다. 투표 전에 현재 투표 정보를 확인하세요.')
    }catch{result.textContent=t('Unable to confirm activation.','활성화 여부를 확인하지 못했습니다.')}
    finally{btn.disabled=false;registry.hidden=false}
  }
}
function contextInputs() {
  return `<label>${t('Poll number','투표 번호')}<input id="poll" type="number" required min="1" step="1" placeholder="1"></label>
  <label>${t('Public voter address','투표자의 공개 주소')}<input id="who" autocomplete="off" required spellcheck="false" placeholder="g1…" maxlength="40"></label>`
}
function values() {
  const poll=Number($('poll').value), voter=$('who').value.trim()
  if(!pollId(poll) || !address(voter)) {
    $('notice').textContent=t('Enter a positive poll number and a 40-character Gno address.','투표 번호와 40자리 Gno 주소를 확인하세요.')
    return null
  }
  return {poll,voter}
}
function verifyView() {
  $('panel').innerHTML=`<div class="grid work">
  <section class="card">
    <h2>${icon('cube',21)}${t('Public reference','공개 기준값')}</h2>
    <div class="pills"><button id="manual" aria-pressed="true">${t('Paste hash','직접 입력')}</button><button id="live" aria-pressed="false">${t('Read Onyx','Onyx 조회')}</button></div>
    <div id="manualBox">
    <label>${t('Commitment from your voting app','투표 앱에서 확인한 제출 해시')}
    <textarea rows="3" id="hash" spellcheck="false" autocomplete="off" placeholder="${t('64 hexadecimal characters','16진수 64자리')}"></textarea></label>
    <p class="hint">${t('Use a trusted record for the right voter and poll. Manual mode only checks equality with the value you supply.','해당 투표와 지갑의 기록을 사용하세요. 직접 입력 모드에서는 붙여 넣은 값과의 일치 여부만 확인합니다.')}</p>
    <button class="link" id="practice">${icon('play',15)}${t('Load the example pair','예시 두 파일로 연습하기')}</button>
    </div>
    <div id="chainBox" hidden>${statusBox()}${contextInputs()}
    <p class="hint">${t('Only the public address and poll ID go to Onyx RPC providers.','공개 주소와 투표 번호만 Onyx 조회 서버에 전송됩니다.')}</p>
    <button id="read" class="primary">${t('Read commitment','기준값 가져오기')}${icon('arrow')}</button>
    <p><a href="${gnoweb}" target="_blank" rel="noreferrer" class="link">Gnoweb ↗</a></p></div>
    <div id="notice" role="status"></div>
  </section>
  <section class="card results"><div class="heading"><h2>${icon('files',22)}${t('Backup files','백업 파일')} <small id="count">0</small></h2><button id="clear" class="link" hidden>${t('Clear all','모두 지우기')}</button></div>
  <input type="file" id="input" multiple hidden accept=".json,.txt">
  <button id="drop"><span class="upload">${icon('up',25)}</span><b>${t('Choose files or drop them here','파일을 선택하거나 여기에 놓으세요')}</b><span>RevealCheck JSON · Chapter TXT · Hushbid JSON</span></button>
  <div class="hint">${t('Up to 20 files, 64 KiB each. Never use wallet keys or recovery phrases.','최대 20개, 각 64 KiB 이하. 지갑 키나 복구 문구를 입력하지 마세요.')}</div>
  <p role="alert" id="fileError"></p><div id="list"></div><div role="status" id="outcome"></div>
  </section></div>`
  bindStatus()
  function reset() { invalidate();$('notice').textContent='';$('read').disabled=false;renderFiles() }
  ;['manual','live'].forEach(k=>$(k).onclick=()=>{
    const m=k==='manual'
    $('manualBox').hidden=!m
    $('chainBox').hidden=m
    $('manual').setAttribute('aria-pressed',m)
    $('live').setAttribute('aria-pressed',!m)
    reset()
    if(m) $('hash').oninput()
  })
  $('hash').oninput=()=>{
    if($('manualBox').hidden) return
    invalidate()
    const hash=$('hash').value.trim().toLowerCase()
    if(hex(hash)) ref={hash}
    $('notice').textContent=hash&&!ref?t('A SHA-256 hash has 64 hex characters.','16진수 64자리를 입력하세요.'):ref?t('Manual reference · not checked on chain','직접 입력한 값 · 체인 미확인'):''
    renderFiles()
  }
  $('practice').onclick=()=>{
    if(rows.length)return
    $('hash').value=fixtures[1].file.hash
    rows=fixtures.map(({name,file})=>({name,file}))
    $('hash').oninput()
  }
  $('poll').oninput=$('who').oninput=reset
  $('read').onclick=async()=>{
    reset()
    const v=values()
    if(!v)return
    const token=epoch
    $('read').disabled=true
    $('notice').textContent=t('Reading Onyx…','조회 중…')
    try {
      const result=await lookup(v.poll,v.voter)
      if(token!==epoch)return
      ref=result
      const status=result.opened?t('Already revealed','공개 완료'):({voting:t('Voting open','투표 중'),reveal:t('Reveal open','공개 기간'),closed:t('Closed','마감')})[result.phase]
      $('notice').innerHTML='<b>'+status+'</b> · #'+result.height+' · R'+result.revision+' · '+result.providers+' RPC'+
        (result.hash?'<code class="full">'+result.hash+'</code>':'<p>'+t('No commitment for this voter.','제출된 표가 없습니다.')+'</p>')
      expiry=setTimeout(()=>{if(token!==epoch)return;reset();$('notice').textContent=t('Refresh this record to check again.','최신 상태를 다시 조회하세요.')},60000)
    } catch {
      if(token!==epoch)return
      $('notice').textContent=t('No reliable record. Check the poll number, package activation and network. Keep all backups.','기록을 확인할 수 없습니다. 투표 번호, 패키지 활성화와 네트워크 상태를 확인하고 백업은 모두 보관하세요.')
    }
    $('read').disabled=false
    renderFiles()
  }
  let loadId=0
  async function load(files) {
    const group=[...files]
    if(!group.length)return
    if(group.length+rows.length>20){$('fileError').textContent=t('Limit 20 files. Clear the list first.','최대 20개입니다. 기존 목록을 지우세요.');return}
    const token=loadId
    const list=$('list')
    $('fileError').textContent=''
    const results=await Promise.all(group.map(async item=>{
      let file
      try { if(item.size<=65536)file=await inspect(await item.text()) }catch{}
      return {file,name:item.name}
    }))
    if(token!==loadId || list!==$('list'))return
    if(rows.length+results.length>20){$('fileError').textContent=t('Limit 20 files.','최대 20개입니다.');return}
    rows.push(...results);renderFiles()
  }
  $('drop').onclick=()=>$('input').click()
  $('input').onchange=()=>{load($('input').files);$('input').value=''}
  $('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('drag')}
  $('drop').ondragleave=()=>$('drop').classList.remove('drag')
  $('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');load(e.dataTransfer.files)}
  $('clear').onclick=()=>{loadId++;rows=[];$('fileError').textContent='';renderFiles()}
}
function createView(){
  $('panel').innerHTML=`<div class="grid work">
  <section class="card">
    <h2>${icon('cube',22)}${t('Onyx testnet','Onyx 테스트넷')}</h2>
    <p class="hint">${t('Create a poll or find an open poll in the realm first.','먼저 Gno에서 투표를 만들거나 진행 중인 투표를 확인하세요.')} <a class="link" href="${gnoweb}" target="_blank" rel="noreferrer">Gnoweb ↗</a></p>
    ${statusBox()}
    ${contextInputs()}
    <label>${t('Your choice','내 선택')}<select id="choice"><option value="yes">${t('Yes','찬성')}</option><option value="no">${t('No','반대')}</option></select></label>
    <button id="make" class="primary">${icon('down')}${t('Generate & save backup','백업 생성 및 저장')}</button>
    <div id="notice" role="alert"></div>
  </section>
  <section class="card">
    <h2>${icon('shield',22)}${t('Sign after saving','저장 후 서명하기')}</h2>
    <div id="draft" aria-live="polite"></div>
    <ol>
      <li>${t('Check the downloaded JSON. It contains your choice and a new private salt. Keep it safe.','JSON 파일 저장을 확인하세요. 선택과 새 비밀값이 들어 있으니 안전하게 보관하세요.')}</li>
      <li>${t('On Gnoweb, call Commit with the poll ID, expected revision (0 for a first vote) and the public hash only. Sign in your own wallet.','Gnoweb에서 Commit을 실행하세요. 투표 번호, 현재 회차(처음은 0), 공개 해시만 입력한 뒤 지갑에서 서명하세요.')}</li>
      <li>${t('Verify your saved files. During the reveal window, call Reveal with the poll ID, choice and salt from the matching file. These values become public.','저장한 파일을 검증하세요. 공개 기간에 맞는 파일의 투표 번호, choice, salt로 Reveal을 실행하세요. 해당 값은 공개됩니다.')}</li>
    </ol>
    <a class="link" href="${gnoweb}" target="_blank" rel="noreferrer">${t('Open realm actions','Gno에서 실행하기')} ↗</a>
  </section></div>`
  bindStatus()
  function clear(){invalidate();$('draft').textContent='';$('notice').textContent='';$('make').disabled=false}
  $('poll').oninput=$('who').oninput=$('choice').onchange=clear
  $('make').onclick=async()=>{
    clear()
    const v=values()
    if(!v)return
    const token=epoch
    $('make').disabled=true
    try {
      const file=await prepare('onyx-1',v.poll,v.voter,$('choice').value)
      if(token!==epoch)return
      const saveAgain=()=>save('revealcheck-'+v.poll+'-'+file.hash.slice(0,10)+'.json',file)
      saveAgain()
      $('draft').innerHTML='<p>'+t('Public hash · unsigned','공개 해시 · 서명 전')+'</p><code class="full">'+file.hash+'</code><div class="heading"><button id="again" class="link">'+t('Save the same file again','같은 파일 다시 저장')+'</button>'+copyButton('draftCopy')+'</div>'
      $('again').onclick=saveAgain
      bindCopy('draftCopy',file.hash)
    } catch { $('notice').textContent=t('Use an up-to-date browser on HTTPS.','최신 브라우저에서 HTTPS로 접속하세요.');$('make').disabled=false }
  }
}
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>e.preventDefault())
window.addEventListener('pagehide',()=>{invalidate();rows=[];$('dialog').close();$('panel').replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted)show('demo')})
async function boot() {
  for (const {name,choice,salt} of samples) {
    const demo={format:FORMAT,chain:'onyx-1',realm:REALM,poll:1,voter,choice,salt}
    demo.hash=await sha(canonical(demo))
    fixtures.push({name,demo,file:await inspect(JSON.stringify(demo))})
  }
  show('demo')
}
boot().catch(()=>{$('panel').textContent=t('Use a modern browser with Web Crypto on HTTPS or localhost.','HTTPS 또는 localhost에서 Web Crypto를 지원하는 브라우저를 사용하세요.')})
