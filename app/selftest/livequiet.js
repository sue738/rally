// selftest.sh livequiet: a session's last message is written while its open conversation is being read, and then the
// session says nothing more. Each read here is slow (the app holds its answer back 6 s, as of when the read began, as a
// cold or busy worker did), and the lines are stamped past the panel's 45 s poll after a last line. The read in flight
// cannot have the last message; only a read after it can. It used to be dropped (a read already running for that
// session) and the stale answer taken for it, so the last message stayed off the panel until the session wrote again
// or the card was opened again: minutes, or for good.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const c=(live.cards||[]).find(x=>x.agent==='claude'&&x.id===ST_ENV.session);
if(!c)return {ok:false,bad:['the fixture session is not on the board']};
panelView='talk';openDetail(c,false,{focus:false,view:'talk'});
await wait(()=>$('#mhist .turn'),20000).catch(()=>{});await sleep(1000);
expect('the conversation is drawn before the session writes',!!$('#mhist .turn'));
const stampOf=(txt,k)=>{const m=String(txt||'').match(new RegExp('livequiet '+k+' @(\\d+)'));return m?+m[1]:0};
post({type:'label',agent:c.agent,session:c.id,color:'green'});   // selftest.sh starts writing on this
const seen={},onCard={};const t0=Date.now();
// two slow reads (the one in flight, then the one after it) and some slack: 6 + 6 + 8 s; past that it is not coming
while(Date.now()-t0<45000){
  const now=Date.now(),pan=($('#mhist')||{}).textContent||'';
  const sc=JSON.stringify((live.cards||[]).find(x=>x.agent===c.agent&&x.id===c.id)||{});
  for(const k of [1,2]){
    if(seen[k]==null){const s=stampOf(pan,k);if(s)seen[k]=now-s}
    if(onCard[k]==null){const s=stampOf(sc,k);if(s)onCard[k]=now-s}
  }
  if(seen[2]!=null){await sleep(500);break}
  await sleep(200);
}
out.panelMs=[seen[1]==null?null:seen[1],seen[2]==null?null:seen[2]];out.cardMs=[onCard[1]==null?null:onCard[1],onCard[2]==null?null:onCard[2]];
expect('the card has the last message (the board saw it) '+JSON.stringify(out.cardMs),onCard[2]!=null);
expect('the last message, written while a read ran, reaches the open conversation '+JSON.stringify(out.panelMs),seen[2]!=null);
expect('… within the read in flight and the one after it (20 s; took '+seen[2]+' ms)',seen[2]!=null&&seen[2]<=20000);
closeDetail('selftest');
return {ok:bad.length===0,bad,...out};
