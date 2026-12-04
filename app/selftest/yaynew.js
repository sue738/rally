// selftest.sh yaynew: Your Turn empty — a 新規セッション button right under All caught up opens 新規,
// and ⌘N is said on it and on the header's ＋ 新規. On an open 新規 the header's ＋ 新規｜難問｜ライト change the strength
// (既定 / 難問 / ライト) and never close the form. The board is the fixture's, its cards moved off Your Turn.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const bad=[];const out={};
const expect=(what,cond)=>{if(!cond)bad.push(what)};
await wait(()=>document.querySelectorAll('section.col .card:not(.skel)').length>0,15000);termOpen(false);
const was=(live.cards||[]).map(c=>[c,c.column]);
try{
  for(const c of live.cards||[])c.column='working';render();await sleep(200);out.cols=[...document.querySelectorAll('section.col')].map(x=>x.dataset.col+':'+x.querySelectorAll('.card').length+(x.querySelector('.yay')?'+yay':'')).join(' ');
  const b=$('.yay .yaynew');out.text=b&&b.textContent;out.header=$('#new').textContent;
  expect('an empty Your Turn has a 新規セッション button',!!b&&/新規セッション/.test(b.textContent));
  expect('… saying ⌘N',!!b&&/⌘N/.test(b.textContent));
  expect('the header ＋ 新規 says ⌘N',/⌘N/.test($('#new').textContent));
  if(b){b.click();await sleep(300)}
  expect('the button opens 新規',!$('#detail').hidden&&$('#new').classList.contains('on'));
  // ＋ 新規｜難問｜ライト on an open 新規: the strength changes, the form stays (× / Esc / ⌘N close it)
  const pair=()=>(($('#nmodel')||{dataset:{}}).dataset.model||'')+'・'+(($('#neffort')||{dataset:{}}).dataset.e||'');
  const claude=($('#nagent')||{dataset:{}}).dataset.v==='claude';
  const ta=$('#ntext');if(ta)ta.value='書きかけ';
  $('#newlight').click();await sleep(100);out.light=pair();
  expect('ライト on an open 新規 picks its pair and stays open',!$('#detail').hidden&&panelKey==='new'&&$('#newlight').classList.contains('on')&&(!claude||out.light==='sonnet・low'));
  $('#new').click();await sleep(100);out.std=pair();
  expect('＋ 新規 on an open 新規 does not close it',!$('#detail').hidden&&panelKey==='new'&&$('#new').classList.contains('on'));
  expect('… it puts the model and 深さ back to 既定',out.std==='・'&&!$('#newlight').classList.contains('on')&&!$('#newhard').classList.contains('on'));
  expect('… and what is typed stays',!!$('#ntext')&&$('#ntext').value==='書きかけ');
  $('#newhard').click();await sleep(100);out.hard=pair();
  expect('難問 after it picks its pair',!$('#detail').hidden&&$('#newhard').classList.contains('on')&&(!claude||out.hard==='fable・high'));
  $('#new').click();await sleep(100);
  if($('#ntext'))$('#ntext').value='';
  toggleNew('selftest');await sleep(200);
  expect('⌘N (the 新規 key) still closes it',$('#detail').hidden||panelKey!=='new');
  closeDetail('x');
}finally{for(const [c,k] of was)c.column=k;render()}
return {ok:bad.length===0,bad,out};
