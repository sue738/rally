// selftest.sh startlater: 新規 の あとで end to end, through the app. The 新規 screen's あとで ▾ picks 10分後 and
// Enter holds the start instead of making it: the screen says when, the strip above the lanes lists it, and several
// refreshes (each runs the drain) leave it held. 取り消す takes it back and puts its words back in 新規's box. A second
// one is held and started with 今すぐ開始: it leaves the strip and its card comes onto the board. selftest.sh checks the
// fake claude's argv: the one taken back was never started, the one started now was started once.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
openNew();await sleep(300);
const chip=()=>$('#mbody .laterbtn'),menu=()=>$('#mbody .latermenu'),box=()=>$('#ntext'),state=()=>$('#nstate');
const strip=()=>$('#starts'),rows=()=>[...document.querySelectorAll('#starts .strow')];
const mine=n=>((live.starts||[]).filter(i=>(i.text||'').includes('selftest startlater '+n)));
// the runner's scratch folder (as the `new` scenario starts in): not the home folder, and nobody's project
const dir=ST_ENV.cwd||(live.trusted||[])[0]||live.home;out.dir=dir;
{const ab=$('#nagent [data-v="claude"]');if(ab)ab.click();await sleep(100)}
$('#ndir').value=dir;$('#ndir').dispatchEvent(new Event('input'));
{const row=chip()&&chip().closest('.nsrow'),wt=row&&row.querySelector('#nwt');
  expect('新規\'s options have あとで ▾, after worktree で分ける',!!chip()&&!!wt&&!!(wt.compareDocumentPosition(chip())&Node.DOCUMENT_POSITION_FOLLOWING));}
expect('… off to begin with, and Enter starts',!!chip()&&!chip().classList.contains('on')&&/開始/.test(($('#mbody .nskeys')||{}).textContent||''));
const pick=async()=>{chip().click();await sleep(150);const ok=!!menu()&&!menu().hidden;menu().querySelector('[data-mins="10"]').click();await sleep(150);return ok};
const opened=await pick();
expect('it opens the menu of あとで送る (10分後 … and a time of day), in a start\'s words',opened&&menu().querySelectorAll('button[data-mins]').length===4&&!!menu().querySelector('.laterinput')&&/開始/.test(menu().querySelector('.laterset').textContent));
expect('10分後 turns it on, and the box says Enter now holds the start',chip().classList.contains('on')&&/10分後/.test(chip().textContent)&&/予約/.test(($('#mbody .nskeys')||{}).textContent||''));
const idle=async()=>{await wait(()=>!$('#mbody').dataset.sending,20000).catch(()=>{})};
const hold=async v=>{await idle();const t=box();t.value=v;t.dispatchEvent(new Event('input'));
  t.onkeydown({key:'Enter',shiftKey:false,isComposing:false,keyCode:13,preventDefault(){}});await sleep(200);await idle()};
const t0=Date.now();
await hold('selftest startlater 1');
await wait(()=>/開始を予約しました/.test(state().textContent||''),15000).catch(()=>{});
out.state1=(state().textContent||'').slice(0,80);
expect('the screen says the start is held and when — not that it started',/開始を予約しました/.test(out.state1)&&!/起動しました/.test(out.state1)&&panelKey==='new');
expect('… the chip is off again (it is for one start) and the box is empty',!chip().classList.contains('on')&&!box().value);
for(let k=0;k<20;k++){if(mine(1).length)break;load();await sleep(700)}
await wait(()=>rows().length>0,8000).catch(()=>{});
const h1=mine(1)[0]||{};out.sendAt1=h1.sendAt?clock(h1.sendAt):'';
expect('the start is held for ten minutes on, in the folder and with the agent picked',mine(1).length===1&&h1.sendAt>=t0+10*60000&&h1.sendAt<t0+10*60000+60000&&h1.agent==='claude'&&h1.dir===dir);
{const r=rows()[0],b=strip().getBoundingClientRect(),l=document.querySelector('section.col').getBoundingClientRect();
  out.row=r?r.textContent.replace(/\s+/g,' ').slice(0,120):'';
  expect('the strip above the lanes lists it: its time, the agent, the ask, 今すぐ開始 and 取り消す',!strip().hidden&&rows().length===1&&!!r&&r.textContent.includes(clock(h1.sendAt))&&/claude/.test(r.textContent)&&/selftest startlater 1/.test(r.textContent)&&!!r.querySelector('.stnow')&&!!r.querySelector('.stcancel'));
  expect('… above the lanes, not over them',b.height>0&&b.bottom<=l.top+1);}
// several refreshes, each running the drain: it does not start before its time
for(let k=0;k<4;k++){load();await sleep(800)}
expect('nothing starts before its time',mine(1).length===1&&!mine(1)[0].error&&!(live.cards||[]).some(c=>/selftest startlater 1/.test(c.title||'')));
post({type:'selftestshot',name:'startlater'});await sleep(900);
rows()[0].querySelector('.stcancel').click();await sleep(400);
out.cancelSaid=(($('#starts .stsaid')||{}).textContent)||'';
for(let k=0;k<8&&mine(1).length;k++){load();await sleep(700)}
expect('取り消す takes it out of the list, and says so',!mine(1).length&&!rows().length&&/起動の予約を取り消しました/.test(out.cancelSaid));
expect('… and its words are back in 新規\'s box',box().value==='selftest startlater 1');
// a second one, started now
box().value='';box().dispatchEvent(new Event('input'));
await pick();
await hold('selftest startlater 2');
for(let k=0;k<20;k++){if(mine(2).length)break;load();await sleep(700)}
await wait(()=>rows().length>0,8000).catch(()=>{});
expect('a second start is held',mine(2).length===1&&rows().length===1);
const before=new Set((live.cards||[]).map(c=>c.agent+':'+c.id));
if(rows()[0])rows()[0].querySelector('.stnow').click();
await sleep(300);
expect('今すぐ開始: the row waits on the answer',!rows()[0]||rows()[0].querySelector('.stnow').disabled);
for(let k=0;k<30&&mine(2).length;k++){await sleep(700);load()}
expect('… and the start leaves the list once it is made',!mine(2).length);
// the session it started: a card that was not on the board before (the fake claude writes its transcript a moment later)
const fresh=()=>(live.cards||[]).filter(c=>c.agent==='claude'&&!c.subagent&&!before.has(c.agent+':'+c.id));
for(let k=0;k<25&&!fresh().length;k++){load();await sleep(800)}
out.card=fresh().map(c=>({column:c.column,title:(c.title||'').slice(0,40),project:short(c.project||'')}));
expect('its card comes onto the board',fresh().length===1);
expect('the strip is gone with nothing held',!(live.starts||[]).length?strip().hidden||!rows().length:true);
closeDetail('selftest');
return {ok:bad.length===0,bad,...out};
