import {microGnot, gnot} from '../docs/seal-core.js'
import {settle, repurchase, retire} from '../docs/seal-reserve.js'

const money=n=>(n?gnot(String(n)):'0')+' GNOT'
const initial=[4,3,3]
const teams=['A','B','C']

export function reserve($,t,notice) {
  const history=[]
  const input=(n,i)=>`<label>${teams[i]} / ${n} LEAF<select id="units${i}">${
    Array.from({length:n+1},(_,v)=>`<option ${v===[4,2,0][i]?'selected':''}>${v}</option>`).join('')
  }</select></label>`
  $('body').innerHTML=`<div class="grid">
    <article class="card stamp" aria-live="polite" id="ledger"></article>
    <section class="card">
      <div class="stack" id="settings">
        <h2>${t('팀별 발급 건수','Reviews per team')}</h2>
        <small>${t('세 팀이 10 LEAF를 1개당 1 GNOT에 선결제했다고 가정합니다.','Assume three teams prepaid 1 GNOT each for 10 LEAF in total.')}</small>
        <div class="actions">${initial.map(input).join('')}</div>
        <label>${t('운영비','Operating costs')} · GNOT<input id="cost" inputmode="decimal" value="4"></label>
        <small>${t('사용분에서 운영비를 뺀 뒤 남은 금액의 25%를 적립해요. 미사용분과 문서 대금은 제외합니다.',
        'Set aside 25% of used credits’ value after costs. Unused credits and invoice payments are excluded.')}</small>
        <button class="primary" id="settle">${t('준비금 정산','Calculate reserve')}</button>
      </div>
      <div class="stack" id="market" hidden>
        <h2>${t('매입과 소각','Buyback and burn')}</h2>
        <div class="inline"><label>${t('판매 팀','Seller')}<select id="seller"></select></label>
        <label>${t('매입 단가','Unit price')} · GNOT<input id="quote" inputmode="decimal" value="0.25"></label></div>
        <button class="primary" id="buy">${t('준비금으로 1 LEAF 매입','Buy back 1 LEAF')}</button>
        <button class="primary" id="burn">${t('보유분 1 LEAF 소각','Burn 1 treasury LEAF')}</button>
        <small>${t('매입하면 팀 잔액에서 금고로 옮겨집니다. 소각해야 총량이 줄어요.',
          'A purchase moves a credit into the treasury. Burning it reduces supply.')}</small>
      </div>
      <div id="step" role="status" hidden></div>
      <div class="actions"><button id="undo">${t('한 단계 취소','Undo step')}</button>
      <button id="reset">${t('처음부터','Reset')}</button></div>
    </section>
  </div>`
  function render(message) {
    const s=history.at(-1) || settle([0,0,0],0)
    const row=(title,value)=>`<div><dt>${title}</dt><dd>${value}</dd></div>`
    $('ledger').innerHTML=`<div class="between"><span class="kicker">LEAF · ${t('모의 정산','SIMULATION')}</span>
      <span class="tag">${t('잔여','Supply')} ${10-s.used-s.burned} / 10</span></div>
      <div><small>${t('남은 준비금','Available reserve')}</small><div class="big" id="remaining">${money(s.reserve)}</div></div>
      <dl>${row(t('사용분','Service proceeds'),money(s.proceeds))}
        ${row(t('운영비','Operating costs'),money(s.cost))}
        ${row(t('적립액','Set aside'),money(s.spent+s.reserve))}
        ${row(t('매입 지출','Spent'),money(s.spent))}</dl>
      <dl class="ticket">${row(t('A · B · C 잔액','Teams A · B · C'),s.balances.join(' · ')+' LEAF')}
        ${row(t('발급 시 소진','Used for reviews'),s.used+' LEAF')}
        ${row(t('금고 보유','In treasury'),s.held+' LEAF')}
        ${row(t('매입 후 소각','Burned after buyback'),s.burned+' LEAF')}</dl>`
    $('settings').hidden=!!history.length
    $('market').hidden=$('undo').disabled=!history.length
    $('buy').disabled=!s.reserve || !s.balances.some(Boolean)
    $('burn').disabled=!s.held
    const seller=Number($('seller').value)
    $('seller').innerHTML=teams.map((name,i)=>`<option value="${i}" ${s.balances[i]?'':'disabled'}>${name} · ${s.balances[i]} LEAF</option>`).join('')
    $('seller').selectedIndex=s.balances[seller]?seller:s.balances.findIndex(Boolean)
    if(message)notice('step',message,'','ok')
    else $('step').hidden=true
  }
  $('settle').onclick=()=>{
    try {
      const cost=$('cost').value.trim()
      history.push(settle(teams.map((_,i)=>Number($('units'+i).value)),/^0(\.0{1,6})?$/.test(cost)?0:Number(microGnot(cost))))
      render(history[0].reserve?t('정산 완료','Reserve calculated'):t('운영비를 빼면 적립할 금액이 없어요.','No reserve after costs.'))
    } catch {notice('step',t('운영비를 소수 여섯 자리 이내로 입력하세요.','Enter a nonnegative cost with up to six decimals.'),'','error')}
  }
  $('buy').onclick=()=>{
    try {
      const price=Number(microGnot($('quote').value.trim()))
      history.push(repurchase(history.at(-1),$('seller').selectedIndex,price))
      render(t('1 LEAF를 금고로 옮겼어요.','Moved 1 LEAF into the treasury.'))
    } catch {notice('step',t('단가는 0보다 크고 남은 준비금 이하여야 해요.','Enter a positive price within the reserve.'),'','error')}
  }
  $('burn').onclick=()=>{
    history.push(retire(history.at(-1)))
    render(t('금고에서 1 LEAF를 소각했어요.','Burned 1 treasury LEAF.'))
  }
  $('undo').onclick=()=>{history.pop(); render(t('직전 단계를 취소했어요.','Last step undone.'))}
  $('reset').onclick=()=>reserve($,t,notice)
  render()
}
