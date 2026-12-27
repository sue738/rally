// selftest.sh route: まとめ役 end to end, through the app. The fake claude answers the choosing with "new, d1, sonnet".
// The box above the lanes: Enter says what will be done with 取り消す counting down; 取り消す puts the words back; left
// alone it is sent once the time is up; an approval is not routed; 記録 lists all three. selftest.sh checks the fake
// claude's argv: the one taken back was never started, the other was started once, with the words as typed.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const shot=async n=>{await sleep(400);post({type:'selftestshot',name:n});await sleep(900)};
const box=()=>$('#rttext'),lines=()=>[...document.querySelectorAll('#rtlines .rtline')];
const text=()=>lines().map(e=>e.textContent).join(' | ');
const enter=v=>{const b=box();b.focus();b.value=v;b.dispatchEvent(new Event('input'));
  b.onkeydown({key:'Enter',shiftKey:false,isComposing:false,keyCode:13,preventDefault(){}})};
const R=e=>e.getBoundingClientRect();
const first=document.querySelector('section.col');
expect('the box is above the lanes, as wide as they are',!!box()&&R($('#route')).bottom<=R(first).top+1&&R($('#route')).width>200&&Math.abs(R($('#route')).left-R(first).left)<2);
await shot('route-box');
enter('selftest route 1 新しい画面を作って');
expect('Enter takes the words out of the box at once',box().value==='');
await wait(()=>document.querySelector('#rtlines .rtundo')&&/起こします|Starting a new/.test(text()),20000).catch(()=>{});
out.waiting=text().slice(0,160);
expect('it says what will be done, where and in which model, with 取り消す counting down',/起こします|Starting a new/.test(out.waiting)&&/Sonnet/.test(out.waiting)&&/残り\d秒|\(\ds\)/.test(out.waiting));
await shot('route-waiting');
const u=$('#rtlines .rtundo');if(u)u.click();await sleep(300);
expect('取り消す puts the words back in the box and takes the line away',box().value==='selftest route 1 新しい画面を作って'&&!lines().length);
await sleep(6000);
enter('selftest route 2 ログインの不具合を直して');
await wait(()=>/起こしました|Started a new/.test(text()),30000).catch(()=>{});
out.done=text().slice(0,160);
expect('left alone, it is sent when the time is up',/起こしました|Started a new/.test(out.done));
expect('… with nothing left to cancel',!$('#rtlines .rtundo'));
await shot('route-sent');
enter('いいよ');
await wait(()=>/返事欄|reply box/.test(text()),20000).catch(()=>{});
out.approval=text().slice(0,160);
expect('an approval is not routed, and stays in the box',/返事欄|reply box/.test(out.approval)&&box().value==='いいよ');
await shot('route-approval');
$('#rtlogbtn').click();
await wait(()=>document.querySelectorAll('#rtlog .rtrow').length>=3,10000).catch(()=>{});
const rows=[...document.querySelectorAll('#rtlog .rtrow')].map(e=>e.textContent);out.rows=rows.slice(0,3);
expect('記録 lists the three with what became of each',rows.length>=3&&/送らなかった|Not sent/.test(rows[0])&&/送った|Sent/.test(rows[1])&&/取り消した|Cancelled/.test(rows[2]));
expect('nothing of the box sticks out of the list',R($('#route')).right<=R($('main')).right+1&&$('#route').scrollWidth<=$('#route').clientWidth+1);
await shot('route-log');
box().value='';box().dispatchEvent(new Event('input'));$('#rtlogbtn').click();box().blur();
return {ok:bad.length===0,bad,out};
