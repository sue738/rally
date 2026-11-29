// selftest.sh livelag: a session writes while its conversation is open — how long until the new message is on its card,
// and how long until it is in the conversation beside it? selftest.sh appends a message every few seconds to a fixture
// session once this script has coloured its card (each message carries the time it was written); the page is watched
// ten times a second. The conversation must not trail the transcript by more than a moment: it used to wait for a
// 5 s poll while the card was redrawn as soon as the file moved, so the list ran ahead of the session you were reading.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const c=(live.cards||[]).find(x=>x.agent==='claude'&&x.id===ST_ENV.session);
if(!c)return {ok:false,bad:['the fixture session is not on the board']};
panelView='talk';openDetail(c,false,{focus:false,view:'talk'});
await wait(()=>$('#mhist .turn'),8000).catch(()=>{});await sleep(500);
// the cursor is in the message box, as it is whenever you have a session open and are about to answer it: the panel
// is not redrawn under a box being typed in, and the conversation has to move all the same
{const box=$('#mbody .msg textarea');if(box){box.focus();box.value='selftest: 次に送る文を書いている途中';box.dispatchEvent(new Event('input'))}
  out.typing=typingInPanel();expect('the cursor is in the message box',out.typing)}
const N=7,LIMIT=2500;
const state={},card={},panel={};
const stampOf=(txt,k)=>{const m=String(txt||'').match(new RegExp('livelag '+k+' @(\\d+)'));return m?+m[1]:0};
post({type:'label',agent:c.agent,session:c.id,color:'green'});   // selftest.sh starts writing on this
const t0=Date.now();
while(Date.now()-t0<90000){
  const now=Date.now();
  const sc=JSON.stringify((live.cards||[]).find(x=>x.agent===c.agent&&x.id===c.id)||{});
  const cardsTxt=[...document.querySelectorAll('section.col .card')].map(e=>e.textContent).join('\n');
  const pan=($('#mhist')||{}).textContent||'';
  for(let k=1;k<=N;k++){
    if(state[k]==null){const s=stampOf(sc,k);if(s)state[k]=now-s}
    if(card[k]==null){const s=stampOf(cardsTxt,k);if(s)card[k]=now-s}
    if(panel[k]==null){const s=stampOf(pan,k);if(s)panel[k]=now-s}
  }
  if(panel[N]!=null&&now-t0>3000){await sleep(1500);break}
  await sleep(100);
}
const row=o=>Array.from({length:N},(_,i)=>o[i+1]==null?null:o[i+1]);
out.stateMs=row(state);out.cardMs=row(card);out.panelMs=row(panel);
const seen=out.panelMs.filter(x=>x!=null);
out.panelWorst=seen.length?Math.max(...seen):null;
expect('every message written reaches the open conversation ('+JSON.stringify(out.panelMs)+')',seen.length===N);
expect('… within '+LIMIT+' ms of being written (worst '+out.panelWorst+' ms)',seen.length===N&&out.panelWorst<=LIMIT);
// the conversation is never behind what its own card already shows
const behind=[];for(let k=1;k<=N;k++){const a=card[k]!=null?card[k]:state[k];if(a!=null&&(panel[k]==null||panel[k]>a+1000))behind.push(k)}
out.behind=behind;
expect('… and it is not a second or more behind its card for any of them (behind for: '+behind.join(',')+')',!behind.length);
closeDetail('selftest');
return {ok:bad.length===0,bad,...out};
