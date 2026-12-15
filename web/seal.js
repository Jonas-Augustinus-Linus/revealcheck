import {reserve} from './reserve.js'
import {address, REALM, sha, toHex} from '../docs/core.js'
import {SEAL_REALM, digest, receiptLine, parseReceipt, hashFile, microGnot, gnot, matches, canIssue, validId} from '../docs/seal-core.js'
import {readPoll, readReceipt, readFunding} from '../docs/seal-network.js'
import {parsePortleaf, fingerprint} from '../docs/portleaf.js'

const $ = id => document.getElementById(id)
const en = new URLSearchParams(location.search).get('lang') === 'en'
const t = (ko, english) => en ? english : ko
const now = () => Math.floor(Date.now()/1000)
const stamp = seconds => seconds > 8640000000000 ? String(seconds) :
  new Date(seconds*1000).toLocaleString(en?'en-GB':'ko-KR', {hour12:false})
const short = text => text.slice(0,9)+'…'+text.slice(-7)
const save = (name, text) => {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(new Blob([text], {type:'text/plain'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href), 30000)
}
const sampleText = 'Portleaf / Community translation\nDeliverable: handbook\nVersion: 2\n'
const sample = {
  chain:'dev', owner:'g1spg9r5dhlk0j7lzd8vr523uvd80ptxrqdt7gtr', id:'ab'.repeat(16),
  issuer:'g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5', payee:'g1f4v282mwyhu29afke4vq5r2xzcm6z3ftnugcnv',
  amount:'3500000', poll:7, issuedAt:0, expires:now()+86400
}
const tabs = {
  demo:t('발급 체험','Try a review'),
  create:t('안건 만들기','New request'),
  verify:t('기록 검증','Verify record'),
  reserve:t('준비금','Reserve')
}
let page = 0, timer, sponsored=false, elapsed=false, refunded=false
const lang = t('ko','en')
document.documentElement.lang = lang
const standalone=!location.pathname.endsWith('/seal.html') && location.protocol!=='file:'
$('home').href=(standalone?'https://jonas-augustinus-linus.github.io/revealcheck/':
  location.protocol==='file:'?'index.html':'./')+'?lang='+lang
$('language').textContent = t('EN','한국어')
$('menu').innerHTML = Object.entries(tabs).map(([key,title])=>`<button data-tab="${key}">${title}</button>`).join('')
$('foot').innerHTML = `<span>${t('파일은 기기에서만 처리합니다. 결제나 서명을 실행하지 않습니다.','Files stay on this device. No payments or signatures.')}</span>
<a target="_blank" rel="noopener noreferrer" href="https://github.com/Jonas-Augustinus-Linus/revealcheck/tree/feat/portleaf-seal">RevealCheck · GitHub ↗</a>`
function show(tab) {
  page++
  clearTimeout(timer)
  if (!Object.hasOwn(tabs,tab)) tab='demo'
  $('language').href='?lang='+t('en','ko')+'#'+tab
  $('menu').querySelectorAll('button').forEach(b=>{
    b.onclick=()=>{ location.hash = b.dataset.tab }
    if(b.dataset.tab===tab)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  $('body').replaceChildren()
  if(tab==='demo') practice(page)
  else if(tab==='create') create(page)
  else if(tab==='reserve') {
    heading(t('LEAF 준비금은 어떻게 쌓이나요?','How does the reserve grow?'),
      t('발급 체험과 별개인 모의 계산입니다. 실제 거래는 없으며 탭을 나가면 초기화돼요.',
        'An independent simulation. No funds change hands. Leaving this tab resets the example.'))
    reserve($,t,notice)
  } else verify(page)
}
function heading(title, sub) {
  $('head').innerHTML=`<h1>${title}</h1><p>${sub}</p>`
}
function notice(id,title,detail='',state='') {
  const box=$(id)
  box.className='notice '+state
  box.hidden=false
  const label=document.createElement('strong')
  label.textContent=title
  box.replaceChildren(label,document.createTextNode(detail))
}
function draw(hash) {
  // Decorative, deterministic fingerprint. Always show all hexadecimal bytes too.
  let x=0
  const bars=Array.from(hash,c=>{
    const value=parseInt(c,16), width=1+value%4
    const bar=`<rect x="${x}" width="${width}" height="26" fill="currentColor"/>`
    x+=width+1+(value>>2)
    return bar
  })
  return `<svg class="bars" aria-hidden="true" viewBox="0 0 ${x} 26" preserveAspectRatio="none">${bars.join('')}</svg>`
}
const addressField=(id,title)=>`<label>${title}<input id="${id}" autocomplete="off" placeholder="g1…" spellcheck="false"></label>`
const priceField=`<label>${t('요청 금액','Requested amount')} · GNOT<input id="price" inputmode="decimal" autocomplete="off" placeholder="3.5"></label>`
const fileField=(id,label,accept='')=>`<label>${label}<input type="file" id="${id}" accept="${accept}"></label>`
const amountLabel = t('수취 주소','Recipient')
const ownerLabel = t('요청자 주소','Request owner')
const issuerLabel = t('발급 담당자 주소','Issuer address')
const fileLabel=t('대조할 문서 · 최대 32 MiB','Document to compare · up to 32 MiB')
const invalidFile=t('파일을 읽지 못했어요. 크기와 형식을 확인하세요.','Cannot read file. Check its size and format.')
const networkField=(dev)=>`<label>${t('네트워크','Network')}<select id="chain">
<option value="onyx-1">Onyx · onyx-1</option>${dev?'<option value="dev">Local · dev</option>':'<option value="gnoland-1">Mainnet · gnoland-1</option>'}
</select></label>`

function ticket(r,label) {
  // Only display values with validated alphabets. Never interpolate filenames or raw input.
  return `<article class="card stamp">
    <div class="between"><span class="kicker">PORTLEAF · ${r.chain.toUpperCase()}</span><span class="tag">${label}</span></div>
    <div><small>${t('검토 기준 금액','Reference amount')}</small><div class="big">${gnot(r.amount)} GNOT</div></div>
    <dl>
      <div><dt>${amountLabel}</dt><dd><code>${short(r.payee)}</code></dd></div>
      ${r.poll?`<div><dt>RevealCheck</dt><dd>${t('투표','Poll')} #${r.poll}</dd></div>`:''}
      ${r.invoiceId?`<div><dt>Portleaf</dt><dd>#${r.invoiceId}</dd></div>`:''}
      <div><dt>${t('요청 만료','Expires')}</dt><dd>${stamp(r.expires)}</dd></div>
    </dl>
    <div class="ticket"><div class="between"><small>${t('문서 지문','Document fingerprint')}</small><span class="kicker">SHA-256</span></div>
    ${draw(r.fileHash)}<code>${r.fileHash}</code></div>
  </article>`
}
function details(r) {
  const rows=[[amountLabel,r.payee], [ownerLabel,r.owner], [issuerLabel,r.issuer],['ID',r.id],
    ['Portleaf ref',r.reference], [t('안건 지문','Request digest'),r.digest],
    [t('발급 시각','Issue time'),r.issuedAt?stamp(r.issuedAt):null]]
  return `<details class="card"><summary>${t('전체 주소와 기록 정보','Addresses and record details')}</summary>
    ${rows.filter(row=>row[1]).map(([key,v])=>`<p><small>${key}</small><code>${v}</code></p>`).join('')}</details>`
}
async function practice(session) {
  heading(t('검토한 문서와 같은가요?','Is this the file you reviewed?'),
    t('번역본 두 개를 비교해 보세요. 문서와 결제 조건이 일치하면 연습용 기록을 발급할 수 있어요.',
      'Compare two versions of a translation. Issue a practice record when the file and payment terms match.'))
  const draftText=sampleText.replace('Version: 2','Version: 1')
  const draftHash=await sha(draftText)
  sample.fileHash = await sha(sampleText)
  sample.digest = await digest(sample)
  if(page!==session)return
  $('body').innerHTML=`<div class="grid practice">
    <div class="stack">${ticket(sample,t('모의 투표 종료','Simulated · Closed'))}
    <div class="card">
      <div class="between"><h3>${t('팀 A · 연습 잔액','Team A · Practice balance')}</h3><b id="balance"></b></div>
      <div class="between"><h3>${t('팀 B · 요청자','Team B · Owner')}</h3><b id="ownerBalance"></b></div>
      <small id="supply"></small>
      <details><summary>${t('발급권 배분과 투표 결과','Allocation and vote')}</summary>
      <p>${t('주최자가 10 LEAF를 A·B·C팀에 4·3·3개씩 배정했어요. 1건 발급 시 1개가 소진돼요.',
        'The organizer split 10 LEAF among three teams (4, 3, 3). Each issuance consumes one unit.')}</p>
      <p>${t('찬성 3 · 반대 1 · 미공개 1. 투표는 참고 의견이며 송금 권한이 없어요.',
        '3 yes · 1 no · 1 unrevealed. Votes do not authorize transfers.')}</p></details>
    </div>${details(sample)}</div>
    <section class="card">
      <div class="between"><h2>${t('검토할 파일 선택','Select a document')}</h2><span class="tag">${t('로컬 체험','Practice')}</span></div>
      <div class="choices">
        <button id="draft">${t('초안','Draft')}<small>handbook-v1.txt</small></button>
        <button id="final">${t('최종본','Final copy')}<small>handbook-v2.txt</small></button>
      </div>
      <p id="preview" class="mono"></p>
      <details><summary>${t('수취 주소와 금액 변경','Edit recipient and amount')}</summary>
        ${addressField('payee',amountLabel)}${priceField}
        <button class="text" id="restore">${t('원래 조건으로 복원','Restore original terms')}</button>
      </details>
      <div id="match" role="status"></div>
      <div class="sponsor">
        <div class="between"><strong id="payerLabel"></strong><span class="tag">${t('연습용','Practice')}</span></div>
        <small id="fundState" role="status"></small>
        <div class="actions">
          <button id="sponsor">${t('B팀이 1 LEAF 후원','Reserve 1 LEAF from B')}</button>
          <button id="expire" hidden>${t('미발급 만료 체험','Simulate expiry')}</button>
          <button id="reclaim" hidden>${t('B팀으로 1 LEAF 회수','Return 1 LEAF to B')}</button>
        </div>
      </div>
      <button id="issue" class="primary" disabled>${t('검토 기록 발급 · 1 LEAF','Issue review · 1 LEAF')}</button>
      <div class="actions" id="downloads" hidden><button id="saveRecord">${t('기록 저장','Save record')}</button>
        <button id="saveFile">${t('최종본 저장','Save document')}</button></div>
      <small>${t('실제 자산은 이동하지 않습니다. 기록과 최종본을 저장한 뒤 ‘기록 검증’에서 다시 대조할 수 있어요.',
        'No assets move. Save both files to compare them again in Verify record.')}</small>
      <button id="restart" class="text">${t('체험 초기화','Restart demo')}</button>
    </section>
  </div>`
  let final=false
  function update() {
    const issued=sample.issuedAt>0
    $('balance').textContent=(issued && !sponsored?3:4)+' LEAF'
    $('ownerBalance').textContent=(sponsored && !refunded?2:3)+' LEAF'
    $('supply').textContent=t('연습 잔량 ','Demo supply ')+(issued?9:10)+' / 10 LEAF'
    $('draft').setAttribute('aria-pressed',!final)
    $('final').setAttribute('aria-pressed',final)
    $('preview').textContent=final?sampleText:draftText
    const match=matches(sample,final?sample.fileHash:draftHash,$('payee').value,$('price').value)
    const expired=elapsed || now()>=sample.expires
    $('sponsor').hidden=sponsored || issued || expired
    $('expire').hidden=!sponsored || issued || expired
    $('reclaim').hidden=!sponsored || issued || !expired || refunded
    $('payerLabel').textContent=refunded?t('후원금 회수 완료','Credit returned'):
      sponsored?t('요청자 후원 · B팀','Sponsored by team B'):t('발급자 부담 · A팀','Issuer pays · Team A')
    $('fundState').textContent=refunded?t('미사용분이 B팀에 돌아갔어요. 소각된 수량은 0개예요.','The unused credit is back with B. No burn.'):
      sponsored?(issued?t('B팀의 후원분 1개를 썼어요. A팀에서는 차감하지 않았어요.','One sponsored credit used. No charge to A.'):
        expired?t('발급 기한이 지나 후원분을 회수할 수 있어요.','Expired. The owner can reclaim the reserved credit.'):
          t('이 안건에 1개를 맡겼어요. 발급 시 소진되고 미발급 만료 시 회수할 수 있어요.','One credit locked to this request. Issue to consume or reclaim after expiry.')):
        issued?t('A팀에서 1개를 썼어요.','One team A credit used.'):
        t('B팀이 이 안건의 발급 비용을 대신 낼 수 있어요. 후원은 투표에 영향을 주지 않아요.','B can cover this request. Sponsorship has no voting power.')
    $('issue').disabled=issued || expired || !match
    $('downloads').hidden=!issued
    if(issued) {
      $('issue').textContent=t('발급 완료 · 중복 차감 없음','Issued · Cannot charge twice')
      notice('match',t('연습 기록을 발급했어요','Practice record issued'),t('1 LEAF 소진 · 결제 미확인','1 LEAF used · Payment unverified'),'ok')
    } else if(expired) notice('match',t('연습 기한이 지났어요. 체험을 초기화하세요.','Practice expired. Restart the demo.'),'','error')
    else if(match) notice('match',t('문서와 조건이 일치해요','File and terms match'),sponsored?t('후원분에서만 1 LEAF를 씁니다.','Only the reserved LEAF will be spent.'):t('발급 시 A팀에서 1 LEAF를 씁니다.','Issue with 1 LEAF from A.'),'ok')
    else notice('match',final?t('수취 주소 또는 금액이 달라요','Payment terms differ'):t('검토한 문서와 달라요','Different document'),
      t('발급이 중단됐어요. LEAF는 차감되지 않았습니다.','Issuance blocked. No LEAF spent.'),'error')
    for (const id of ['draft','final','payee','price','restore']) $(id).disabled=issued
  }
  $('draft').onclick=()=>{final=false;update()}
  $('final').onclick=()=>{final=true;update()}
  $('payee').oninput=$('price').oninput=update
  $('restore').onclick=()=>{
    $('payee').value=sample.payee
    $('price').value=gnot(sample.amount)
    update()
  }
  $('sponsor').onclick=()=>{
    if(!sponsored && !sample.issuedAt && now()<sample.expires)sponsored=true
    update()
  }
  $('expire').onclick=()=>{
    if(sponsored && !sample.issuedAt)elapsed=true
    update()
  }
  $('reclaim').onclick=()=>{
    if(sponsored && !sample.issuedAt && (elapsed || now()>=sample.expires))refunded=true
    update()
  }
  $('issue').onclick=()=>{
    update()
    const issuedAt=now()
    if($('issue').disabled || issuedAt>=sample.expires)return update()
    sample.issuedAt=issuedAt
    update()
  }
  $('saveRecord').onclick=async()=>save('Seal-practice.txt',await receiptLine(sample))
  $('saveFile').onclick=()=>save('handbook-v2.txt',sampleText)
  $('restart').onclick=()=>{
    sponsored=elapsed=refunded=false
    sample.issuedAt=0
    sample.expires=now()+86400
    show('demo')
  }
  $('restore').click()
  if(sample.issuedAt) {
    final=true
    update()
  }
}

async function readText(file) {
  if(!file || file.size>65536)throw Error('Invalid record')
  return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
}

function create(session) {
  heading(t('투표할 문서와 조건을 고정하세요','Bind the document before voting'),
    t('1. 파일 선택   →   2. 투표 제목 생성   →   3. 투표 중에 요청 등록',
      '1. Select a file   →   2. Create a poll title   →   3. Open the request during voting'))
  $('body').innerHTML=`<div class="grid">
    <section id="form" class="card">
      <h2>${t('검토 요청','Review request')}</h2>
      ${networkField(true)}
      <details id="archive" hidden><summary>${t('Portleaf 개발 영수증과 대조','Cross-check a Portleaf dev receipt')}</summary>
        ${fileField('portleaf',t('선택 사항 · 영수증 JSON','Optional receipt JSON'),'.json')}
        <small>${t('원본, 수취 주소, 금액이 모두 영수증과 같을 때만 새 로컬 안건을 만듭니다. 기존 결제나 투표를 소급 인증하지 않아요.',
          'Check all three fields before preparing a new local request. This does not verify any past payment or vote.')}</small>
      </details>
      ${fileField('original',t('검토할 원본 · 최대 32 MiB','Original file · up to 32 MiB'))}
      ${addressField('owner',ownerLabel)}
      ${addressField('issuer',issuerLabel)}
      ${addressField('payee',amountLabel)}
      ${priceField}
      <label>${t('발급 기한 · 기기 시간','Issue by · local time')}<input id="until" type="datetime-local"></label>
      <small>${t('개표가 끝난 뒤까지 여유를 두세요. 주소, 금액, 파일 지문은 등록 시 공개됩니다.','Allow time after the reveal window. Addresses, amount and file hash become public when registered.')}</small>
      <button class="primary" id="prepare">${t('투표 제목 만들기','Prepare poll title')}</button>
    </section>
    <div class="stack">
      <div class="notice" id="message" role="status"></div>
      <section class="card" hidden id="instructions"></section>
      <section class="card"><h3>${t('두 계약의 역할','Two realms')}</h3>
        <p>${t('RevealCheck는 투표를 기록하고 Seal은 해당 투표와 문서를 연결합니다. 양쪽이 같은 체인에서 활성화돼야 합니다.',
          'RevealCheck holds the votes. Seal binds the document to a poll. Both realms must be live on the same chain.')}</p>
        <small>${t('초안만 생성합니다. 사용 전 네트워크와 배포 상태를 직접 확인하세요.','Unsigned drafts only. Check the network and deployment before use.')}</small>
      </section>
    </div></div>`
  const tomorrow=new Date(Date.now()+86400000)
  $('until').value=new Date(tomorrow.getTime()-tomorrow.getTimezoneOffset()*60000).toISOString().slice(0,16)
  let version=0
  function clear() {
    version++
    $('instructions').replaceChildren()
    $('instructions').hidden=true
    notice('message',t('서명 전 준비 단계','Before signing'),
      t('문서 원본은 이 기기에서만 읽고, 안건 지문으로 투표 제목을 만듭니다.','Only the digest becomes a poll title. Your file stays on this device.'))
  }
  clear()
  $('form').oninput=clear
  $('chain').onchange=()=>{
    clear()
    $('portleaf').value=''
    $('archive').hidden=$('chain').value!=='dev'
  }
  $('prepare').onclick=async()=>{
    clear()
    const rev=version
    const current=()=>page===session && version===rev
    try {
      const file=$('original').files[0]
      if(!file || file.size>33554432)throw Error()
      const r={chain:$('chain').value, id:toHex(crypto.getRandomValues(new Uint8Array(16))),
        owner:$('owner').value.trim(),issuer:$('issuer').value.trim(),payee:$('payee').value.trim(),
        amount:microGnot($('price').value),expires:Math.floor(Date.parse($('until').value)/1000)}
      if(!(r.expires > now()+120))throw Error()
      const archive=r.chain==='dev' && $('portleaf').files[0]
      r.fileHash=await hashFile(file)
      if(archive) {
        let matched=false
        try {
          const ref=await parsePortleaf(await readText(archive))
          matched=ref.amount===r.amount && ref.payee===r.payee &&
            (r.fileHash===ref.fileHash || (file.size>0 && await fingerprint(r.fileHash,file.size)===ref.fileHash))
        } catch { /* Reject malformed Portleaf data without echoing it. */ }
        if(!current())return
        if(!matched)return notice('message',t('영수증과 대조하지 못했어요','Could not match receipt'),
          t('개발 영수증 형식, 원본, 수취 주소와 금액을 확인하세요.','Check the dev receipt format, document, recipient and amount.'),'error')
      }
      r.digest=await digest(r)
      if(!current())return
      notice('message',t('서명하지 않은 초안','Unsigned draft'),t('다시 생성하면 새 요청 ID와 다른 투표 제목이 만들어져요.','Preparing again changes the ID and title.'),'ok')
      const title='PL '+r.digest
      const out=$('instructions')
      out.innerHTML=`<h2>1 · RevealCheck</h2>
        <p>${t('아래 제목으로 새 투표를 만드세요. 투표와 공개에 각각 최소 60초가 필요합니다. 두 단계 모두 발급 기한 전에 끝나도록 설정하세요.',
          'Create a poll with this title. Allow at least 60 seconds each for voting and reveal. Both must end before the issue deadline.')}</p>
        <pre id="pollTitle">${title}</pre>
        <button id="copy">${t('제목 복사','Copy title')}</button>
        <small>${r.chain} · ${REALM}</small>
        <h2 class="line">2 · Portleaf Seal</h2>
        <p>${t('투표가 진행되는 동안 요청자 지갑에서 아래 값으로 Open을 호출하세요. 마지막 값은 새 투표 번호입니다.',
          'Call Open as the owner while voting is open. Replace the last value with the new poll number.')}</p>
        <small>${SEAL_REALM}</small>
        <pre id="openArgs">Open
id      ${r.id}
issuer  ${r.issuer}
fileHash  ${r.fileHash}
payee   ${r.payee}
amount  ${r.amount}
expires ${r.expires}
poll    &lt;${t('투표 번호','poll number')}&gt;</pre>
        <small>${t('amount는 ugnot 단위입니다. 자금을 첨부하지 마세요.','Amount is in ugnot. Do not attach funds.')}</small>
        <details><summary>${t('선택 · 요청자가 1 LEAF 후원하기','Optional · Sponsor a review')}</summary>
        <p>${t('Open 후 요청자만 이 안건에 1개를 맡길 수 있어요. 남은 기한이 30일 이내여야 합니다. 발급 전에는 돌려받을 수 없고, 기한이 지났을 때 미발급이면 회수할 수 있어요.',
          'After Open, only the owner can reserve one credit with at most 30 days left. It stays locked until issue or expiry. Reclaim only if expired and unissued.')}</p>
        <pre id="sponsorArgs">Sponsor
id      ${r.id}
digest  ${r.digest}</pre>
        <small>${t('미발급 만료 후 요청자만 호출','Owner only, after expiry without issue')}</small>
        <pre>Reclaim
id      ${r.id}</pre></details>
        <button id="saveDraft">${t('등록 정보 저장','Save instructions')}</button>
        <p>${t('공개 후에는 요청자 주소와 요청 ID로 기록을 조회하세요.','Look up the record using the owner address and request ID.')}</p>`
      out.hidden=false
      $('saveDraft').onclick=()=>save('Seal-'+r.id+'-draft.txt',
        [r.chain, 'owner '+r.owner, REALM, title, SEAL_REALM, $('openArgs').textContent,
          'Optional owner sponsorship after Open, with at most 30 days left', $('sponsorArgs').textContent,
          'Only if unissued after expiry: Reclaim '+r.id].join('\n'))
      $('copy').onclick=async()=>{
        try {
          await navigator.clipboard.writeText(title)
          if(current())$('copy').textContent=t('복사 완료','Copied')
        } catch {
          if(current())window.getSelection().selectAllChildren($('pollTitle'))
        }
      }
      out.scrollIntoView({block:'nearest'})
    } catch {
      if(current())notice('message',t('입력값을 확인하세요','Check the request'),
        t('원본 파일, 유효한 Gno 주소 세 개, 양수 금액(소수점 6자리 이내), 2분 이후의 기한이 필요합니다.',
          'Select a file, three valid Gno addresses, a positive amount with up to six decimals and a deadline more than two minutes away.'),'error')
    }
  }
}

function verify(session) {
  heading(t('기록과 원본을 대조하세요','Check a record against the original'),
    t('포트리프 개발 영수증 또는 Seal 기록을 불러오세요. 파일 일치 여부는 결제 증명이 아닙니다.',
      'Load a Portleaf dev receipt or Seal record. A matching file does not establish payment.'))
  $('body').innerHTML=`<div class="grid">
    <section class="card">
      <h2>1 · ${t('기록 불러오기','Load record')}</h2>
      <div class="choices"><button id="local">${t('파일 열기','Local file')}</button>
        <button id="network">${t('체인 조회','Read chain')}</button></div>
      <div id="fileBox" class="stack">
        ${fileField('receipt',t('Portleaf 영수증 JSON 또는 Seal 기록 TXT','Portleaf receipt JSON or Seal record TXT'),'.txt,.json')}
        <small>${t('문서가 첨부된 Portleaf 개발용 영수증과 Seal의 ps1 기록만 읽습니다. 투표 백업이나 지갑 키를 넣지 마세요.',
          'Use a Portleaf dev receipt with an attachment or a ps1 Seal record. Never open a vote backup or wallet key here.')}</small>
      </div>
      <div id="chainBox" class="stack" hidden>
        ${networkField(false)}${addressField('owner',ownerLabel)}
        <label>${t('요청 ID','Request ID')}<input id="requestId" autocomplete="off" spellcheck="false" placeholder="32 hex"></label>
        <small>${t('조회 시 공개 요청자 주소, 요청 ID, 투표 번호를 선택한 네트워크의 노드에 보냅니다. 계약이 활성화돼 있어야 합니다.',
          'A read sends the public owner, request ID and poll number to the selected network. Both realms must be live.')}</small>
        <button id="read" class="primary">${t('공개 기록 조회','Read public record')}</button>
      </div>
      <div role="status" id="info" hidden></div>
      <div id="ref"></div>
    </section>
    <section class="card stack">
      <h2>2 · ${t('문서와 조건 확인','Compare terms')}</h2>
      ${fileField('candidate',fileLabel)}
      <div id="paired" class="stack" hidden>
        ${fileField('bill',t('선택 사항 · Portleaf 개발 영수증 JSON','Optional Portleaf dev receipt JSON'),'.json')}
        <small>${t('영수증을 선택하면 수취 조건을 자동으로 대조합니다.','Choose a receipt to compare its recipient and amount directly.')}</small>
        <button id="unpair" class="text" hidden>${t('영수증 빼기','Remove receipt')}</button>
      </div>
      <div id="manual" class="stack">
        ${addressField('payee',amountLabel)}
        ${priceField}
        <small>${t('요청서와 별도로 확인한 수취 주소와 금액을 입력하세요.','Enter the recipient and amount you expected independently.')}</small>
      </div>
      <div id="match" role="status"></div>
      <div id="result" class="stack"></div>
    </section>
  </div>`
  let version=0, record, vote, candidate, marker, loadedAt, bill, pairing=0
  function update() {
    $('result').replaceChildren()
    if(!record)return notice('match',t('기록을 먼저 선택하세요','Load a record first'))
    if(bill==='pending')return notice('match',t('영수증을 읽고 있어요','Reading receipt…'))
    if(bill==='invalid')return notice('match',invalidFile,'','error')
    if(!candidate)return notice('match',t('대조할 원본 파일을 선택하세요','Select the original document'))
    const marked=record.reference && marker===record.fileHash
    const actual=marked?marker:candidate
    if(actual!==record.fileHash)return notice('match',t('문서가 다릅니다','Different document'),t('파일 지문이 일치하지 않습니다.','The file hashes differ.'),'error')
    if(bill && bill.fileHash!==candidate && bill.fileHash!==marker)
      return notice('match',t('결제 영수증에 다른 문서가 연결돼 있어요','Receipt references a different file'),'','error')
    const recipient=bill?bill.payee:$('payee').value.trim()
    const price=bill?gnot(bill.amount):$('price').value
    if(!matches(record,actual,recipient,price))
      return notice('match',t('파일 일치 · 조건 확인 필요','File matches · check terms'),
        t('수취 주소와 금액도 일치해야 합니다.','Match the recipient and amount too.'),'error')
    notice('match',t('문서와 조건이 일치해요','Document and terms match'),
      (marked?t('Portleaf 파일 지문을 대조했어요. ','Portleaf fingerprint matched. '):'')+
      t('결제 여부는 확인하지 않았습니다.','Payment remains unverified.'),'ok')
    if(bill) {
      $('result').innerHTML='<small>Portleaf dev #'+bill.invoiceId+' · ref</small><code>'+bill.reference+'</code>'
    }
    if(!vote || record.funding==='refunded' || now()-loadedAt>=60 || !canIssue(record,vote,now()))return
    const r=record
    $('result').innerHTML=`<h3>${t('발급자용 초안 · 서명 전','Unsigned issuer instructions')}</h3>
      <small>${r.funding==='reserved'?t('지정된 발급자가 Issue를 호출하면 후원분 1개만 소진돼요.','Only the designated issuer can issue. One sponsored credit will be used.'):t('지정된 발급자가 본인 잔액에서 1 LEAF를 사용합니다.','The designated issuer uses one of their own credits.')}</small>
      <pre>${r.chain}
${SEAL_REALM}
Issue
owner   ${r.owner}
id      ${r.id}
fileHash  ${actual}
payee   ${r.payee}
amount  ${r.amount}</pre>`
  }
  function clear() {
    version++
    clearTimeout(timer)
    record=vote=candidate=marker=bill=null
    $('paired').hidden=$('unpair').hidden=true
    $('manual').hidden=false
    $('bill').value=''
    $('info').hidden=true
    $('ref').replaceChildren()
    for(const key of ['candidate','payee','price']) {
      $(key).value=''
      $(key).disabled=true
    }
    update()
  }
  function source(network) {
    clear()
    $('fileBox').hidden=network
    $('chainBox').hidden=!network
    $('network').setAttribute('aria-pressed',network)
    $('local').setAttribute('aria-pressed',!network)
    $('receipt').value=''
  }
  $('network').onclick=()=>source(true)
  $('local').onclick=()=>source(false)
  $('chainBox').oninput=clear
  $('chain').onchange=clear
  source(false)
  const current=rev=>page===session && version===rev
  function render(r, label) {
    record=r
    $('paired').hidden=r.chain!=='dev' || !!r.reference
    $('ref').className='stack'
    $('ref').innerHTML=ticket(r,label)+details(r)
    for(const key of ['candidate','payee','price']) $(key).disabled=false
    update()
  }
  $('receipt').onchange=async event=>{
    clear()
    const rev=version
    try {
      const text=await readText(event.target.files[0])
      const line=text.trim()
      let r
      if(line.startsWith('ps1|')) {
        const f=line.split('|')
        r=await parseReceipt(line,f[1],f[4],f[5])
      } else {
        r={...await parsePortleaf(text),chain:'dev'}
      }
      if(!current(rev))return
      notice('info',t('로컬 파일 · 출처 미확인','Local file · unauthenticated'),
        r.reference?t('원래 요청의 ref 값과 아래 전체 참조값을 대조하세요.','Compare the full reference with the original request link.'):
          t('저장된 파일은 수정될 수 있습니다. 실제 발급 여부는 체인에서 확인하세요.','Files can be edited. Read the chain to confirm issuance.'))
      render(r,r.reference?'Portleaf dev':t('저장된 파일','Saved file'))
    } catch {
      if(current(rev))notice('info',invalidFile,'','error')
    }
  }
  $('read').onclick=async()=>{
    clear()
    const rev=version
    const chain=$('chain').value, owner=$('owner').value.trim(), id=$('requestId').value.trim()
    if(!address(owner) || !validId(id))return notice('info',t('공개 주소와 32자리 소문자 16진수 ID를 확인하세요.','Check the address and 32-character lowercase hex ID.'),'','error')
    notice('info',t('공개 기록 확인 중…','Checking public record…'))
    try {
      const {line,height,providers}=await readReceipt(chain,owner,id)
      const r=await parseReceipt(line,chain,owner,id)
      if(!current(rev))return
      const [poll,funding]=await Promise.all([readPoll(chain,r.poll,r.digest),readFunding(r,height)])
      r.funding=funding
      if(!current(rev))return
      if(r.issuedAt && (poll.phase!=='closed'||!poll.yes&&!poll.no))throw Error()
      loadedAt=now()
      vote=poll
      const phase={voting:t('투표 중','Voting'), reveal:t('공개 중','Reveal'),closed:t('종료','Closed')}[poll.phase]
      notice('info',chain+' · Seal #'+height+' · '+t('투표','Poll')+' #'+poll.height+' · '+providers+' RPC',
        phase+' · '+t('찬성 ','Yes ')+poll.yes+' · '+t('반대 ','No ')+poll.no+
          ' · '+t('미공개 ','Unrevealed ')+(poll.sealed-poll.yes-poll.no)+
          (r.issuedAt===0 && r.expires<=loadedAt ? t(' · 발급 기한 만료',' · Expired') : ''))
      render(r,r.issuedAt?t('발급됨','Issued'):t('미발급','Not issued'))
      const summary=document.createElement('div')
      summary.className='notice'
      summary.id='funding'
      const expired=r.expires<=loadedAt
      summary.textContent={
        issuer:r.issuedAt?t('발급자 부담 · 1 LEAF 소진','Issuer paid · 1 LEAF used'):t('후원 없음 · 발급자 부담','No sponsor · Issuer pays'),
        reserved:expired?t('미발급 만료 · 요청자가 Reclaim으로 1 LEAF 회수 가능','Expired · Owner can reclaim 1 LEAF'):t('요청자 후원 · 1 LEAF 보관 중','Owner sponsored · 1 LEAF reserved'),
        sponsored:t('요청자 후원 · 1 LEAF 소진','Owner sponsored · 1 LEAF used'),
        refunded:t('미발급 만료 · 후원분 회수 완료','Expired · Reserved credit returned')
      }[funding]+' · '+t('투표 결과는 승인이나 결제를 뜻하지 않아요.','Votes indicate neither approval nor payment.')
      $('ref').append(summary)
      const btn=document.createElement('button')
      btn.textContent=t('기록 저장','Save record')
      btn.onclick=()=>save('Seal-'+id+'.txt',line)
      $('ref').append(btn)
      timer=setTimeout(()=>{
        if(!current(rev))return
        clear()
        notice('info',t('기록을 다시 조회하세요','Read the record again'))
      },r.issuedAt || r.expires<=loadedAt ? 60000 : Math.min(60000,r.expires*1000-Date.now()))
    } catch {
      if(current(rev))notice('info',t('조회 결과를 확인하지 못했어요','No confirmed result'),
        t('배포 상태, 저장된 요청 ID, 네트워크와 투표 정보를 확인하세요.','Check deployment, ID, network and poll binding.'),'error')
    }
  }
  $('bill').onchange=async event=>{
    const rev=version, seq=++pairing
    const file=event.target.files[0]
    if(!file) return $('unpair').click()
    bill='pending'
    $('manual').hidden=true
    $('unpair').hidden=false
    update()
    let result
    try { result=await parsePortleaf(await readText(file)) }
    catch { result='invalid' }
    if(!current(rev) || seq!==pairing)return
    bill=result
    update()
  }
  $('unpair').onclick=()=>{
    pairing++
    bill=null
    $('bill').value=''
    $('manual').hidden=false
    $('unpair').hidden=true
    update()
  }
  let selection=0
  $('candidate').onchange=async event=>{
    const rev=version, seq=++selection
    candidate=marker=null
    update()
    try {
      const file=event.target.files[0]
      const hash=await hashFile(file)
      const pointer=file.size && (record?.reference || record?.chain==='dev') ? await fingerprint(hash,file.size) : null
      if(!current(rev) || seq!==selection)return
      candidate=hash
      marker=pointer
      update()
    } catch {
      if(current(rev) && seq===selection)notice('match',invalidFile,'','error')
    }
  }
  $('payee').oninput=$('price').oninput=update
}

window.addEventListener('hashchange',()=>show(location.hash.slice(1)))
window.addEventListener('pagehide',()=>{page++;clearTimeout(timer);$('body').replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted)show(location.hash.slice(1))})
if(globalThis.crypto?.subtle)show(location.hash.slice(1))
else heading(t('안전한 연결이 필요해요','Secure context required'),t('HTTPS 또는 localhost에서 열어 주세요.','Open via HTTPS or localhost.'))
