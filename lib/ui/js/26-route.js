/**
 * まとめ役 (lib/route.js): one box above the lanes. Enter chooses where the request goes, a line says what will be
 * done, and it is sent after RT_WAIT_S seconds; until then 取り消す puts the words back in the box. Whatever is not
 * sent (an approval, a session that asked something, a failure) goes back to the box too.
 */
const RT_WAIT_S=5,RT_LATE_MS=150000,RT_DONE_MS=30000,RT_DRAFT='routedraft';
const rtItems=new Map();   // token → {token, text, phase: deciding|waiting|sending|done|stopped, …}
let rtSeq=0,rtTick=0;
function rtPost(m){
  if(native){post({type:'route',...m});return}
  fetch('api/route',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)})
    .then(r=>r.json()).then(j=>rtAnswer({...j,op:m.op,token:m.token})).catch(e=>rtAnswer({ok:false,error:String(e),op:m.op,token:m.token}));
}
/** What is in the box and what is on its way but not sent: put back after a reload. */
function rtSave(){
  const box=$('#rttext');if(!box)return;
  const held=[...rtItems.values()].filter(i=>i.phase==='deciding'||i.phase==='waiting').map(i=>i.text);
  const all=[...held,box.value].filter(x=>String(x||'').trim()).join('\n');
  try{if(all)localStorage.setItem(RT_DRAFT,all);else localStorage.removeItem(RT_DRAFT)}catch(e){}
}
function rtFit(){const b=$('#rttext');if(!b||!b.style)return;b.style.height='auto';b.style.height=Math.min(160,b.scrollHeight)+'px'}
/** The words back in the box, above whatever was typed since. */
function rtBack(text){
  const box=$('#rttext');if(!box)return;
  box.value=String(box.value||'').trim()?text+'\n'+box.value:text;
  rtFit();rtSave();
}
function rtSubmit(){
  const box=$('#rttext'),text=String((box&&box.value)||'').trim();if(!text)return;
  for(const [k,i] of rtItems)if(i.phase==='done'||i.phase==='stopped')rtItems.delete(k);
  const it={token:'rt'+Date.now()+'-'+(++rtSeq),text,phase:'deciding'};
  rtItems.set(it.token,it);
  box.value='';rtFit();rtSave();rtDraw();
  rtPost({op:'decide',text,token:it.token});
  it.late=setTimeout(()=>{if(it.phase!=='deciding')return;rtStop(it,t('応答がないので送っていません'),true)},RT_LATE_MS);
}
function rtStop(it,msg,back){
  clearTimeout(it.late);it.phase='stopped';it.msg=msg;
  if(back&&!it.back){it.back=true;rtBack(it.text)}
  rtSave();rtDraw();
}
function rtCancel(it){
  clearTimeout(it.late);
  if(it.key)rtPost({op:'cancel',key:it.key,token:it.token});
  // still being chosen: the choice is taken back as it arrives
  if(it.phase==='deciding')it.cancelled=true;else rtItems.delete(it.token);
  rtBack(it.text);it.back=true;rtDraw();
  const box=$('#rttext');if(box&&box.focus)box.focus();
}
function rtGo(it){
  if(it.phase!=='waiting')return;
  it.phase='sending';rtSave();rtDraw();
  rtPost({op:'go',key:it.key,token:it.token});
  it.late=setTimeout(()=>{if(it.phase==='sending')rtStop(it,t('応答が遅れています。届いたかはカードで確かめてください'),false)},RT_LATE_MS);
}
/** Counts the waiting lines down, and sends the ones whose time has come. */
function rtCount(){
  clearTimeout(rtTick);
  let any=false;
  for(const it of rtItems.values()){
    if(it.phase!=='waiting')continue;
    if(Date.now()>=it.at){rtGo(it);continue}
    any=true;
    const b=$('#rtlines .rtline[data-token="'+it.token+'"] .rtundo');if(b)b.textContent=t('取り消す(残り{n}秒)',{n:Math.ceil((it.at-Date.now())/1000)});
  }
  if(any)rtTick=setTimeout(rtCount,200);
}
const rtName=d=>d.title||t('(無題)');
const rtModel=m=>m?m.charAt(0).toUpperCase()+m.slice(1):'';
const rtWhere=d=>[d.dir?short(d.dir):'',d.kind==='new'?rtModel(d.model):''].filter(Boolean).join(' / ');
function rtWhy(r){
  const title=rtName(r);
  if(r.kind==='approval')return t('承認の返事は振り分けません。聞いてきたセッションの返事欄で返してください');
  if(r.kind==='waiting')return r.waiting==='permission'?t('「{title}」は許可の返事待ちなので送っていません',{title}):t('「{title}」は質問の返事待ちなので送っていません',{title});
  if(r.kind==='command')return t('コマンドは振り分けません。「{title}」の返事欄で送ってください',{title});
  return '✗ '+(r.error||t('送れませんでした'));
}
function rtPlan(it){
  const d=it.d,title=rtName(d);
  if(d.kind==='new')return t('新しいセッションを起こします');
  if(d.busy)return t('「{title}」の今の作業の後に送ります',{title});
  return d.kind==='resume'?t('「{title}」を再開して送ります',{title}):t('「{title}」に返信します',{title});
}
function rtDone(r){
  const title=rtName(r);
  if(r.result==='started')return r.unconfirmed?t('新しいセッションの起動を頼みました(まだ返事がありません)'):t('新しいセッションを起こしました');
  if(r.result==='queued')return t('「{title}」に送る文を預かりました。手が空いたら送ります',{title});
  return r.kind==='resume'?t('「{title}」を再開して送りました',{title}):t('「{title}」に送りました',{title});
}
/** The answer to one of rtPost's: the app calls this through window.__kanban.routed. */
function rtAnswer(r){
  if(!r)return;
  if(r.op==='list'){rtLogDraw(r.items||[]);return}
  const it=rtItems.get(r.token);
  if(r.op==='cancel'){if(r.claimed&&typeof flash==='function')flash(t('もう送っているので取り消せませんでした'));rtLogRefresh();return}
  // nobody is waiting for this choice any more (the page was told it was late): it must not stay pending
  if(!it){if(r.op==='decide'&&r.key)rtPost({op:'cancel',key:r.key,token:r.token});return}
  if(r.op==='decide'){
    clearTimeout(it.late);
    if(it.cancelled||it.phase!=='deciding'){rtItems.delete(it.token);if(r.key)rtPost({op:'cancel',key:r.key,token:it.token});rtDraw();return}
    if(!r.ok){it.d=r;rtStop(it,rtWhy(r),true);rtLogRefresh();return}
    it.d=r;it.key=r.key;it.phase='waiting';it.at=Date.now()+RT_WAIT_S*1000;
    rtDraw();rtCount();rtLogRefresh();return}
  if(r.op==='go'){
    clearTimeout(it.late);
    it.d={...it.d,...r};
    if(!r.ok){rtStop(it,rtWhy(r),!r.saved);rtLogRefresh();return}
    it.phase='done';it.msg=rtDone(it.d);rtSave();rtDraw();rtLogRefresh();
    setTimeout(()=>{if(rtItems.get(it.token)===it){rtItems.delete(it.token);rtDraw()}},RT_DONE_MS);
    setTimeout(load,1200);setTimeout(load,5000)}
}
/** The card a line is about, once it is on the board. */
function rtCard(d){
  const id=d&&(d.session||d.short);
  return id?(live.cards||[]).find(c=>c.agent==='claude'&&!c.subagent&&(d.session?c.id===d.session:String(c.id).startsWith(d.short))):null;
}
function rtLineHtml(it){
  const d=it.d||{},going=it.phase==='deciding'||it.phase==='sending';
  const msg=it.phase==='deciding'?t('送り先を決めています…'):it.phase==='waiting'?rtPlan(it):it.phase==='sending'?t('送っています…'):it.msg;
  const where=it.phase==='stopped'?'':rtWhere(d);
  const link=(d.session||d.short)&&it.phase!=='deciding';
  return '<div class="rtline'+(it.phase==='stopped'?' bad':'')+'" data-token="'+esc(it.token)+'">'
    +'<div class="rthead">'+(going?'<span class="spin">⠋</span>':'')
    +(link?'<button type="button" class="rtmsg rtopen" title="'+t('セッションを開く')+'">'+esc(msg)+'</button>':'<span class="rtmsg">'+esc(msg)+'</span>')
    +(where?'<code class="rtwhere" title="'+esc(d.dir||'')+'">'+esc(where)+'</code>':'')+'</div>'
    +(it.phase==='deciding'||it.phase==='waiting'?'<button type="button" class="mini rtundo">'+(it.phase==='waiting'?t('取り消す(残り{n}秒)',{n:Math.max(1,Math.ceil((it.at-Date.now())/1000))}):t('取り消す'))+'</button>':'')
    +(it.phase==='done'||it.phase==='stopped'?'<button type="button" class="mini rtx" aria-label="'+t('閉じる')+'">×</button>':'')
    +'<div class="rtreq">'+esc(it.text.split('\n')[0].slice(0,120))+'</div></div>';
}
function rtDraw(){
  const box=$('#rtlines');if(!box)return;
  box.innerHTML=[...rtItems.values()].filter(i=>!i.cancelled).map(rtLineHtml).join('');
  for(const row of box.querySelectorAll('.rtline')){
    const it=rtItems.get(row.dataset.token);if(!it)continue;
    const u=row.querySelector('.rtundo'),x=row.querySelector('.rtx'),o=row.querySelector('.rtopen');
    if(u)u.onclick=()=>rtCancel(it);
    if(x)x.onclick=()=>{rtItems.delete(it.token);rtDraw()};
    if(o)o.onclick=()=>{const c=rtCard(it.d);if(c)openDetail(c);else if(typeof flash==='function')flash(t('カードはまだボードに出ていません'))};
  }
}
/* 記録: where each request went, in which model, and what became of it */
const RT_KIND={reply:t('返信'),resume:t('再開'),new:t('新規'),approval:t('承認の返事'),waiting:t('返事待ち'),command:t('コマンド'),error:t('失敗')};
const RT_STATE={sent:t('送った'),queued:t('預けた'),cancelled:t('取り消した'),failed:t('送れなかった'),none:t('送らなかった'),pending:t('未送信'),sending:t('送っています')};
function rtLogRowHtml(i){
  const to=[RT_KIND[i.kind]||i.kind,i.title||'',i.dir?short(i.dir):'',rtModel(i.model)].filter(Boolean).join(' · ');
  return '<div class="rtrow"><span class="rtwhen">'+esc(clock(i.at))+'</span><span class="rtstate'+(i.state==='failed'?' bad':'')+'">'+esc(RT_STATE[i.state]||i.state)+'</span>'
    +'<div class="rtreq">'+esc(i.summary||'')+'</div><div class="rtto" title="'+esc(i.dir||'')+'">'+esc(to)+'</div>'+(i.error?'<div class="rterr">'+esc(i.error)+'</div>':'')+'</div>';
}
function rtLogDraw(items){const box=$('#rtlog');if(box&&!box.hidden)box.innerHTML=items.length?items.map(rtLogRowHtml).join(''):'<div class="dim">'+t('まだありません')+'</div>'}
function rtLogRefresh(){const box=$('#rtlog');if(box&&!box.hidden)rtPost({op:'list',token:'list'})}
function rtLogToggle(){
  const box=$('#rtlog'),b=$('#rtlogbtn');if(!box)return;
  box.hidden=!box.hidden;if(b&&b.setAttribute)b.setAttribute('aria-expanded',box.hidden?'false':'true');
  box.innerHTML='';rtLogRefresh();
}
function rtSetup(){
  const box=$('#rttext');if(!box)return;
  try{const d=localStorage.getItem(RT_DRAFT);if(d&&!box.value)box.value=d}catch(e){}
  setTimeout(rtFit,0);
  box.addEventListener('input',()=>{rtFit();rtSave()});
  // Enter that commits an IME conversion must not send
  box.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();rtSubmit()}
    else if(e.key==='Escape'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();e.stopPropagation();box.blur()}};
  const b=$('#rtlogbtn');if(b)b.onclick=rtLogToggle;
}
rtSetup();
