// selftest.sh csum: the summary a compaction leaves is folded on its 会話を要約しました line in 会話, opens there,
// and stays open across the redraw a new turn brings. Drawn as one of your turns it was 10k+ characters to scroll past.
// The conversation is drawn from made-up turns; askHistory is stubbed so no real read lands over them, and put back at the end.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const c=(live.cards||[]).find(x=>x.agent==='claude'&&!x.subagent&&!x.headless);
if(!c)return {ok:true,skipped:'no claude card'};
const a0=window.askHistory;
try{
  panelView='talk';openDetail(c,false,{focus:false,view:'talk'});
  await wait(()=>$('#mhist')&&!$('#mhist .more'),8000).catch(()=>{});
  window.askHistory=()=>{};await sleep(1500);   // a read already on its way lands before ours
  const now=Date.now();let n=0;
  const summary='The summarized conversation included Artifact content.\n\n1. Primary Request and Intent:\n'+'要約の確認用の行です。\n'.repeat(400);
  const turns=[
    {kind:'user',t:now-600000,text:'compact の前の指示'},
    {kind:'assistant',t:now-590000,text:'compact の前の返答'},
    {kind:'mark',t:now-500000,text:'会話を要約しました(903k → 25k)',summary},
    {kind:'assistant',t:now-400000,text:'要約のあとの返答'},
  ];
  const draw=()=>renderHistory({agent:c.agent,session:c.id,turns:turns.slice(),dropped:0});
  draw();await sleep(600);
  const h=()=>$('#mhist'),d=()=>h().querySelector('details.csum');
  expect('the summary is drawn as a fold on its line',!!d());
  expect('… not as one of your turns',![...h().querySelectorAll('.turn.user')].some(u=>u.textContent.includes('要約の確認用')));
  out.closed=d()?Math.round(d().getBoundingClientRect().height):-1;
  expect('folded, it is one line (height '+out.closed+')',out.closed>0&&out.closed<40);
  out.paneShut={h:h().clientHeight,sh:h().scrollHeight};

  // a click on the line opens it
  d().querySelector('summary').click();await sleep(300);
  out.open=Math.round(d().getBoundingClientRect().height);
  expect('a click opens it (height '+out.open+')',d().open&&out.open>400);
  expect('… with the summary in it',d().querySelector('.csumb').textContent.includes('Primary Request and Intent'));

  // a new turn redraws the pane from HTML: it stays open
  n++;turns.push({kind:'assistant',t:now+n*1000,text:'新しい返答 '+n});draw();await sleep(400);
  expect('a redraw for a new turn leaves it open',!!d()&&d().open);

  // closed again, it stays closed across the next redraw
  d().querySelector('summary').click();await sleep(200);
  n++;turns.push({kind:'assistant',t:now+n*1000,text:'新しい返答 '+n});draw();await sleep(400);
  expect('closed again, a redraw leaves it closed',!!d()&&!d().open);
  histStick=true;stickBottom(h());await sleep(300);
}finally{window.askHistory=a0}
return {ok:bad.length===0,bad,...out};
