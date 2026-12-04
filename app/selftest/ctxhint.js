// selftest.sh ctxhint: 長い会話の注意 — past the size set in ⚙ (200k unless changed), one line above the message box says
// the size and what it alone costs per exchange, and offers a new session in the same folder; ⚙ changes the size or turns it off; × hides it
// for that session. Nothing in the message box is held back. Back after the hour its cache is kept, the line says what
// loading the conversation afresh costs on this model and on the one a step lighter, and its button picks that model in
// the message box's own menu; the line is swapped in place when the hour passes under an open panel.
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
  const c2={...c,usage:Object.assign({},c.usage||{},{ctx:260000,model:'claude-opus-5-5',exUsd:0.7,exN:5})},key=c2.agent+':'+c2.id;
  ctxHintHidden.delete(key);
  const show=async()=>{openDetail(c2,false,{focus:false});await sleep(150);return $('#mbody .ctxhint')};
  let h=await show();
  const box=$('#mbody .row.msg.tbox');
  out.text=h?h.textContent:'';
  expect('past 200k the line is there, with the size and a cost',!!h&&/260k/.test(out.text)&&/\$0\.70/.test(out.text));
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
  // back after an hour: the cost of loading it afresh, here and on the lighter model
  const cold={min:60,usd:2.08,from:'opus',lighter:'sonnet',lighterUsd:1.04};
  const c3={...c2,column:'needs-you',idleS:7200,lastT:Date.now()-7200000,usage:{...c2.usage,cold}};
  modelPicked.delete(key);
  openDetail(c3,false,{focus:false});await sleep(150);
  h=$('#mbody .ctxhint');out.cold=h?h.textContent:'';
  expect('back after an hour the line gives the cost, and the lighter model\'s on its button',!!h&&h.dataset.k==='cold'&&/\$2\.08/.test(h.querySelector('.ctxmsg').textContent)&&!!h.querySelector('.ctxlight')&&/sonnet/.test(h.querySelector('.ctxlight').textContent)&&/\$1\.04/.test(h.querySelector('.ctxlight').textContent));
  if(h&&h.offsetParent){out.coldH=Math.round(h.getBoundingClientRect().height);expect('… on no more than three lines',out.coldH>0&&out.coldH<80)}
  const lb=h&&h.querySelector('.ctxlight');if(lb)lb.click();await sleep(50);
  const mb=$('#mbody .msg .mmodel');
  out.picked=modelPicked.get(key)||'';out.mbtn=mb?mb.textContent:'';
  expect('its button picks the lighter model for the next send, as the model menu does',!!lb&&out.picked==='sonnet'&&!!mb&&mb.dataset.model==='sonnet'&&/sonnet/.test(out.mbtn));
  expect('… and says so, once',!!lb&&lb.disabled&&/sonnet/.test(lb.textContent));
  openDetail(c3,true);await sleep(150);
  const lb2=$('#mbody .ctxhint .ctxlight');
  expect('a redraw keeps the pick and the button\'s state',!!lb2&&lb2.disabled&&modelPicked.get(key)==='sonnet');
  // the hour passing under an open panel: the line alone is swapped, what is typed stays
  modelPicked.delete(key);
  const c4={...c3,idleS:300,lastT:Date.now()-300000};
  openDetail(c4,false,{focus:false});await sleep(150);
  const ta=$('#mbody .row.msg.tbox textarea');if(ta)ta.value='書きかけ';
  expect('within the hour it is the size line',($('#mbody .ctxhint')||{dataset:{}}).dataset.k==='size');
  ctxHintSync(c3);
  const h3=$('#mbody .ctxhint'),ta2=$('#mbody .row.msg.tbox textarea');
  expect('when the hour passes the line is swapped in place',!!h3&&h3.dataset.k==='cold'&&h3.nextElementSibling===$('#mbody .row.msg.tbox')&&document.querySelectorAll('#mbody .ctxhint').length===1);
  expect('… and the message box is the same one, with what was typed',ta2===ta&&!!ta2&&ta2.value==='書きかけ');
  const x3=h3&&h3.querySelector('.ctxhide');if(x3)x3.click();await sleep(50);ctxHintSync(c3);
  expect('× hides this line too, and the swap does not bring it back',!!x3&&!$('#mbody .ctxhint'));
  ctxHintHidden.delete(key);modelPicked.delete(key);
  if(ta2)ta2.value='';
  closeDetail('selftest');
}finally{try{if(saved==null)localStorage.removeItem('ctxhint');else localStorage.setItem('ctxhint',saved)}catch(e){}}
return {ok:bad.length===0,bad,...out};
