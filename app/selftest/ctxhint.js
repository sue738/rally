// selftest.sh ctxhint: 長い会話の注意 — past the size set in ⚙ (200k unless changed), one line above the message box says
// the size and what a read costs, and offers a new session in the same folder; ⚙ changes the size or turns it off; × hides it
// for that session. Nothing in the message box is held back.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);
termOpen(false);
let saved=null;try{saved=localStorage.getItem('ctxhint')}catch(e){}
try{
  try{localStorage.removeItem('ctxhint')}catch(e){}
  const c=(live.cards||[]).find(x=>x.agent==='claude'&&!x.subagent&&!x.headless&&x.project);
  if(!c)return {ok:true,skipped:'no claude session on the board'};
  panelView='talk';
  // a copy at 260k (a refresh redraws the panel from the board's own card: measured at once)
  const c2={...c,usage:Object.assign({},c.usage||{},{ctx:260000,model:'claude-opus-5-5',readUsd:0.052})},key=c2.agent+':'+c2.id;
  ctxHintHidden.delete(key);
  const show=async()=>{openDetail(c2,false,{focus:false});await sleep(150);return $('#mbody .ctxhint')};
  let h=await show();
  const box=$('#mbody .row.msg.tbox');
  out.text=h?h.textContent:'';
  expect('past 200k the line is there, with the size and a cost',!!h&&/260k/.test(out.text)&&/\$0\.05/.test(out.text));
  // the order, not the pixels: in the terminal view the message box (and this line with it) is hidden
  expect('… it sits right above the message box',!!h&&h.nextElementSibling===box);
  if(h&&box&&box.offsetParent){const hr=h.getBoundingClientRect();out.h=Math.round(hr.height);expect('… on one or two lines',hr.height>0&&hr.height<60)}
  expect('… the message box is still there and typeable',!!box&&!box.querySelector('textarea').disabled);
  // ⚙ → 長い会話の注意
  $('#setbtn').click();const row=document.querySelector('.setmenu [data-s="ctxhint"]');
  expect('the ⚙ menu has the row, saying 200k',!!row&&/200k/.test(row.textContent));
  if(row)row.click();
  await wait(()=>$('#ctxpop')&&!$('#ctxpop').hidden,3000);
  const pick=n=>{const b=$('#ctxpop button[data-n="'+n+'"]');if(b)b.click();return !!b};
  expect('the sizes and 出さない are offered',pick(300000)&&!!$('#ctxpop button[data-n="0"]'));
  expect('300k: 260k no longer shows it',ctxHintAt()===300000&&!(await show()));
  pick(100000);
  expect('100k: it shows again',ctxHintAt()===100000&&!!(await show()));
  ctxPopOpen(true);pick(0);
  expect('出さない: none, at any size',ctxHintAt()===0&&!(await show()));
  ctxPopOpen(true);pick(200000);ctxPopOpen(false);
  h=await show();
  // × : not again for this session
  const x=h&&h.querySelector('.ctxhide');if(x)x.click();await sleep(50);
  expect('× takes it away, and a redraw does not bring it back',!!x&&!$('#mbody .ctxhint')&&!(await show()));
  ctxHintHidden.delete(key);
  h=await show();
  // 新しいセッション: the 新規 panel in the same folder (nothing is started)
  const nb=h&&h.querySelector('.ctxnew');if(nb)nb.click();
  await wait(()=>panelKey==='new'&&$('#ndir'),3000);
  out.dir=($('#ndir')||{}).value;
  expect('新しいセッション opens 新規 in the same folder',panelKey==='new'&&out.dir===c.project);
  closeDetail('selftest');
}finally{try{if(saved==null)localStorage.removeItem('ctxhint');else localStorage.setItem('ctxhint',saved)}catch(e){}}
return {ok:bad.length===0,bad,...out};
