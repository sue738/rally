/**
 * The lines at the corner of the screen: what became of each request sent from the box. Where it goes and in which
 * model, with 取り消す for TS_WAIT_S seconds; then what was done, or why nothing was sent. The work is `rally route`'s,
 * asked through the app.
 */
const TS_WAIT_S=5,TS_LATE_MS=150000,TS_DONE_MS=8000,TS_HELD='launcherheld';
const tsPost=m=>{const h=typeof window!=='undefined'&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.launcher;if(h)h.postMessage(m)};
const tsItems=new Map();   // token → {token, text, to, phase: deciding|waiting|sending|done|stopped, …}
let tsSeq=0,tsTick=0;
const tsEl=()=>document.getElementById('lines');
const tsEsc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/** What is on its way but not sent: back in the box if the app quits under it. */
function tsSave(){
  const held=[...tsItems.values()].filter(i=>i.phase==='deciding'||i.phase==='waiting').map(i=>i.text).join('\n');
  try{if(held)localStorage.setItem(TS_HELD,held);else localStorage.removeItem(TS_HELD)}catch(e){}
}
/** The box's Enter. `to`: the session picked there, or null. */
function tsSubmit(p){
  for(const [k,i] of tsItems)if(i.phase==='done')tsItems.delete(k);
  const it={token:'l'+Date.now()+'-'+(++tsSeq),text:p.text,to:p.to||null,phase:'deciding'};
  tsItems.set(it.token,it);tsSave();tsDraw();
  tsPost({type:'route',op:it.to?'pick':'decide',text:it.text,to:it.to?it.to.session:'',token:it.token});
  it.late=setTimeout(()=>{if(it.phase==='deciding')tsStop(it,t('応答がないので送っていません'),true)},TS_LATE_MS);
}
function tsStop(it,msg,back){
  clearTimeout(it.late);it.phase='stopped';it.msg=msg;
  if(back&&!it.back){it.back=true;tsPost({type:'draft',text:it.text})}
  tsSave();tsDraw();
}
/** 取り消す: nothing is sent, and the box comes back with the words. */
function tsCancel(it){
  clearTimeout(it.late);
  if(it.key)tsPost({type:'route',op:'cancel',key:it.key,token:it.token});
  // still being chosen: the choice is taken back as it arrives
  if(it.phase==='deciding')it.cancelled=true;else tsItems.delete(it.token);
  it.back=true;tsSave();tsDraw();
  tsPost({type:'back',text:it.text});
}
function tsGo(it){
  if(it.phase!=='waiting')return;
  it.phase='sending';tsSave();tsDraw();
  tsPost({type:'route',op:'go',key:it.key,token:it.token});
  it.late=setTimeout(()=>{if(it.phase==='sending')tsStop(it,t('応答が遅れています。届いたかはカードで確かめてください'),false)},TS_LATE_MS);
}
const tsLeft=it=>t('取り消す(残り{n}秒)',{n:Math.max(1,Math.ceil((it.at-Date.now())/1000))});
/** Counts the waiting lines down, and sends the ones whose time has come. */
function tsCount(){
  clearTimeout(tsTick);
  let any=false;
  for(const it of tsItems.values()){
    if(it.phase!=='waiting')continue;
    if(Date.now()>=it.at){tsGo(it);continue}
    any=true;
    const b=tsEl().querySelector&&tsEl().querySelector('.ln[data-token="'+it.token+'"] .undo');if(b)b.textContent=tsLeft(it);
  }
  if(any)tsTick=setTimeout(tsCount,200);
}
const tsName=d=>d.title||t('(無題)');
/** 'sonnet' → Sonnet, 'claude-opus-5-6' → Opus 5.6; what is not one of those as it is. */
const tsModel=m=>{const x=/(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?:-(\d{1,2})(?!\d))?)?/i.exec(m||'');
  return x?x[1].charAt(0).toUpperCase()+x[1].slice(1).toLowerCase()+(x[2]?' '+x[2]+(x[3]?'.'+x[3]:''):''):m||''};
const tsFolder=d=>String(d||'').replace(/\/+$/,'').split('/').pop()||'';
/** 「行き先 / モデル」. */
const tsDest=d=>[d.kind==='new'?t('新規')+' · '+tsFolder(d.dir):tsName(d),tsModel(d.model)].filter(Boolean).join(' / ');
function tsWhy(r){
  const title=tsName(r);
  if(r.kind==='approval')return t('承認の返事は振り分けません。聞いてきたセッションの返事欄で返してください');
  if(r.kind==='waiting')return r.waiting==='permission'?t('「{title}」は許可の返事待ちなので送っていません',{title}):t('「{title}」は質問の返事待ちなので送っていません',{title});
  if(r.kind==='command')return t('コマンドは振り分けません。「{title}」の返事欄で送ってください',{title});
  return r.error||t('送れませんでした');
}
function tsDone(d){
  const title=tsName(d);
  if(d.result==='started')return d.unconfirmed?t('新しいセッションの起動を頼みました(まだ返事がありません)'):t('新しいセッションを起こしました');
  if(d.result==='queued')return t('「{title}」に送る文を預かりました。手が空いたら送ります',{title});
  return d.kind==='resume'?t('「{title}」を再開して送りました',{title}):t('「{title}」に送りました',{title});
}
/** The answer to one of the route posts (the app calls this). */
function tsAnswer(r){
  if(!r)return;
  const it=tsItems.get(r.token);
  if(r.op==='cancel'){
    if(r.claimed){const x={token:'c'+(++tsSeq),text:'',phase:'stopped',msg:t('もう送っているので取り消せませんでした')};tsItems.set(x.token,x);tsDraw()}
    return}
  // nobody is waiting for this choice any more (it was told late): it must not stay pending
  if(!it){if((r.op==='decide'||r.op==='pick')&&r.key)tsPost({type:'route',op:'cancel',key:r.key,token:r.token});return}
  if(r.op==='decide'||r.op==='pick'){
    clearTimeout(it.late);
    if(it.cancelled||it.phase!=='deciding'){tsItems.delete(it.token);if(r.key)tsPost({type:'route',op:'cancel',key:r.key,token:it.token});tsDraw();return}
    if(it.to&&!r.title)r.title=it.to.title;
    if(!r.ok){it.d=r;tsStop(it,tsWhy(r),true);return}
    it.d=r;it.key=r.key;it.phase='waiting';it.at=Date.now()+TS_WAIT_S*1000;
    tsDraw();tsCount();return}
  if(r.op==='go'){
    clearTimeout(it.late);
    it.d={...it.d,...r,title:r.title||(it.d&&it.d.title)};
    if(!r.ok){tsStop(it,tsWhy(it.d),!r.saved);return}
    it.phase='done';it.msg=tsDone(it.d);tsSave();tsDraw();
    tsPost({type:'sent'});
    setTimeout(()=>{if(tsItems.get(it.token)===it){tsItems.delete(it.token);tsDraw()}},TS_DONE_MS)}
}
function tsLineHtml(it){
  const d=it.d||{},going=it.phase==='deciding'||it.phase==='sending';
  let msg,sub='';
  if(it.phase==='deciding')msg=it.to?tsEsc(it.to.title||t('(無題)')):tsEsc(t('送り先を決めています…'));
  else if(it.phase==='waiting'){msg=tsEsc(tsDest(d));if(d.busy)sub=t('今の作業の後に送ります')}
  else if(it.phase==='sending'){msg=tsEsc(tsDest(d));sub=t('送っています…')}
  else if(it.phase==='done'){msg=tsEsc(it.msg);sub=[d.kind==='new'?tsFolder(d.dir):'',tsModel(d.model)].filter(Boolean).join(' / ')}
  else msg=tsEsc(it.msg);
  const body='<span class="m">'+msg+(sub?'<small>'+tsEsc(sub)+'</small>':'')+'</span>';
  return '<div class="ln'+(it.phase==='stopped'?' bad':'')+'" data-token="'+tsEsc(it.token)+'">'
    +(going?'<span class="spin"></span>':'')
    +(it.phase==='done'&&(d.session||d.short)?'<button type="button" class="open" title="'+t('セッションを開く')+'">'+body+'</button>':body)
    +(it.phase==='deciding'||it.phase==='waiting'?'<button type="button" class="undo">'+(it.phase==='waiting'?tsLeft(it):t('取り消す'))+'</button>':'')
    +(it.phase==='done'||it.phase==='stopped'?'<button type="button" class="x" aria-label="'+t('閉じる')+'">×</button>':'')+'</div>';
}
/** The window is as tall as its lines; with none it goes away. */
function tsFit(){const box=tsEl();tsPost({type:'size',of:'toast',h:tsShown().length?box.offsetHeight||0:0})}
const tsShown=()=>[...tsItems.values()].filter(i=>!i.cancelled).slice(-5);
function tsDraw(){
  const box=tsEl();if(!box)return;
  box.innerHTML=tsShown().map(tsLineHtml).join('');
  for(const row of box.querySelectorAll('.ln')){
    const it=tsItems.get(row.dataset.token);if(!it)continue;
    const u=row.querySelector('.undo'),x=row.querySelector('.x'),o=row.querySelector('.open');
    if(u)u.onclick=()=>tsCancel(it);
    if(x)x.onclick=()=>{tsItems.delete(it.token);tsDraw()};
    if(o)o.onclick=()=>{tsPost({type:'open',session:it.d.session||'',short:it.d.short||''});tsItems.delete(it.token);tsDraw()};
  }
  tsFit();
}
function tsTheme(light){document.body.classList.toggle('light',!!light)}
function tsSetup(){
  if(!tsEl())return;
  try{const d=localStorage.getItem(TS_HELD);if(d){localStorage.removeItem(TS_HELD);tsPost({type:'draft',text:d})}}catch(e){}
  tsPost({type:'ready',of:'toast'});
}
