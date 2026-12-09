// selftest.sh model: a model picked for a session running in the panel's terminal is switched there
// (/model <name> typed first, then the message) — a message typed into the terminal carries no --model.
// Claude Code asks first when the conversation is cached ("Switch model? … the full history gets re-read"): the
// message waits until the terminal says "Set model to", and the question is answered Yes by the pick (12-09: the
// message typed 0.9 s after /model went into that question and was lost, its Enter answering it).
// Also: 会話 / ターミナル switch on the press, so a redraw between press and release cannot eat it.
// Nothing real runs: the fake claude sits in the panel's terminal, dispatch is stubbed, ptyin is recorded, and the
// question and its answer are written onto that terminal's screen as Claude Code draws them.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const c=(live.cards||[]).find(x=>x.agent==='claude'&&!x.subagent&&!x.headless&&!x.alive&&x.aliveChecked&&!panelPty(x)&&x.model!=='fable');
if(!c)return {ok:false,bad:['no stopped claude card on the fixture board']};
const sent=[],typed=[];const d0=window.dispatch,p0=window.post;let asked=0,setAt=0,msgAt=0;
window.dispatch=m=>{sent.push(m);return Promise.resolve()};
window.post=m=>{
  if(m&&m.type==='ptyin'){typed.push(m.data);const p=panelPty(c);
    if(p&&m.data==='/model fable\r'){asked=Date.now();setTimeout(()=>p.xt.write('\r\n  Switch model?\r\n  Your next response will be slower and use more tokens\r\n  ❯ 1. Yes, switch to Fable 5.2\r\n    2. No, go back\r\n  Enter to confirm · Esc to cancel\r\n'),80)}
    else if(p&&m.data==='\r'&&asked&&!setAt){setAt=Date.now();setTimeout(()=>p.xt.write('\x1b[2J\x1b[H  ⎿  Set model to Fable 5.2 and saved as your default for new sessions\r\n'),600)}
    else if(/MODELMSG/.test(m.data)&&!msgAt)msgAt=Date.now();
  }
  return p0(m)};
try{
  panelView='talk';openDetail(c,false,{focus:false,view:'talk'});await wait(()=>$('#mbody .msg textarea'),8000);
  // its claude in the panel, out of sight (as after a message typed there)
  await new Promise((res,rej)=>{if(!panelPtyReady(c,true,()=>res(),'test',()=>rej(new Error('no prompt'))))rej(new Error('no terminal'))});
  const pick=$('#mbody .msg .modelmenu [data-m="fable"]');expect('fable is in the model menu',!!pick);
  if(pick)pick.click();
  const t=$('#mbody .msg textarea');t.value='MODELMSG';t.dispatchEvent(new Event('input'));
  t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  // a second Enter while it switches: /model is not typed again, the message not yet
  await sleep(300);t.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  await wait(()=>typed.some(x=>/\/model fable/.test(x)),15000).catch(()=>{});
  await wait(()=>typed.some(x=>/MODELMSG/.test(x)),15000).catch(()=>{});await sleep(300);
  out.sent=sent.map(m=>m.type);out.typed=typed.slice(0,8);out.ms={answered:setAt-asked,message:msgAt-setAt};
  const i=typed.findIndex(x=>x==='/model fable\r'),y=typed.indexOf('\r',i+1),j=typed.findIndex(x=>/MODELMSG/.test(x));
  expect('/model fable is typed into its terminal, once',i>=0&&typed.filter(x=>x==='/model fable\r').length===1);
  expect('its question is answered (Enter on 1. Yes) before the message',y>i&&j>y);
  expect('the message waits for "Set model to" (not typed into the question)',msgAt>=setAt+600);
  expect('the message is typed once',typed.filter(x=>/MODELMSG/.test(x)).length===1);
  expect('the message is not sent around the terminal',!sent.length);
  const bt=$('#mbody .msg .mmodel');expect('the pick is spent: the button is back to 既定',bt&&bt.dataset.model==='');
  // the view switch on the press: the button is replaced right after it (as a refresh does)
  if($('#mbody .mviews')){
    panelSwitch('term');const b=$('#mbody .mviews button[data-p="talk"]');
    b.dispatchEvent(new PointerEvent('pointerdown',{button:0,bubbles:true,cancelable:true}));
    out.viewAfterPress=panelView;expect('会話 switches on the press',panelView==='talk');
  }else bad.push('no 会話 / ターミナル switch in the panel');
}finally{window.dispatch=d0;window.post=p0;const p=panelPty(c);if(p)ptyClose(p.id)}
return {ok:bad.length===0,bad,out};
