import {lookupBoard} from '../docs/partners.js'
import messages from './partner-messages.json'

// This module is requested only after the visitor selects another app.
// The public query is a separate, explicit step. No backup is passed in.
export function mount(target,app,language,saved,reset,request) {
  const m=messages[language]
  const chapter=app==='chapter'
  target.innerHTML=`
    ${chapter?'<label>'+m.org+'<input id="boardOrg" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="32" placeholder="chapter-demo"></label>':''}
    <label>${chapter?m.election:m.lot}<input id="boardId" autocomplete="off" inputmode="numeric" maxlength="19" placeholder="${chapter?'5':'4'}"></label>
    <button class="link" id="boardExample">${m.example}</button>
    <p class="hint">${chapter?m.chapterHint:m.hushAll}</p>
    <button class="primary" id="readBoard">${m.read} →</button>`
  const id=target.querySelector('#boardId')
  const org=target.querySelector('#boardOrg')
  const button=target.querySelector('#readBoard')
  if(saved) {
    if(org)org.value=saved.org
    id.value=saved.id
  }
  function changed(){
    reset()
    button.disabled=false
  }
  id.oninput=changed
  if(org)org.oninput=changed
  target.querySelector('#boardExample').onclick=()=>{
    if(org)org.value='chapter-demo'
    id.value=chapter?'5':'4'
    changed()
    button.focus()
  }
  button.onclick=()=>{
    const invalid=org && !/^[a-z0-9-]{3,32}$/.test(org.value.trim())?org:
      !/^[1-9][0-9]{0,18}$/.test(id.value.trim())?id:null
    if(invalid){
      reset()
      document.getElementById('notice').textContent=m.bad
      invalid.focus()
      return
    }
    const fields={app,org:org?.value.trim(),id:id.value.trim()}
    request(button,()=>lookupBoard(fields),m.unknown,result=>{
      result.labels=m
      const label=m.records.replace('{count}',result.count)
      return label+' · Onyx · 2 RPC<br>'+m.tip+' '+result.height
    })
  }
}
