/**
 * 新規 の あとで: the starts held for a time (state.starts, lib/starts.js), in a strip above the lanes — where they are
 * seen until they start, whatever the panel shows. Each row says when, which agent, where and with what words, and can
 * be started now or taken back. One the CLI did not take stays, in red, with the CLI's own words: it is not tried again
 * by itself (a second try could be a second session), so the row is where a person decides.
 */
let startsMsg='',startsMsgT=0,startsKick=0,startsBusy=new Set(),startsAsked='';
const startsTold=new Set();
/**
 * A held start that did not start is said in a notification, once: it was set for later because nobody would be looking.
 * Not one whose button was just pressed (its row is being looked at), nor one that failed long ago (the app was just opened
 * onto it: the strip says it). Returns what to post; `startsTold` keeps who was told.
 */
function startsNotices(L,now){
  const out=[];
  for(const k of [...startsTold])if(!L.some(i=>i.key===k&&i.error))startsTold.delete(k);
  for(const i of L){
    if(!i.error||startsTold.has(i.key))continue;
    startsTold.add(i.key);
    if(startsAsked===i.key||startsBusy.has(i.key)||!(now-(i.failedAt||0)<120000))continue;
    out.push({type:'notify',key:'',title:t('⚠ 予約した起動が始まりませんでした · {agent}',{agent:i.agent}),body:(String(i.text||'').trim().split('\n')[0].slice(0,60)+' — '+i.error).slice(0,200)});
  }
  return out;
}
/** A line at the foot of the strip (what a button came to), for a few seconds. */
function startsSaid(m){startsMsg=m||'';clearTimeout(startsMsgT);if(startsMsg)startsMsgT=setTimeout(()=>{startsMsg='';startsDraw((live&&live.starts)||[])},8000);startsDraw((live&&live.starts)||[])}
/** A button's answer is in (the app's ack, or the server's reply): its row's buttons work again, and the list is re-read. */
function startsAnswered(r){
  const key=startsAsked;startsAsked='';startsBusy.delete(key);
  // a start that did not take keeps its row, with the reason in it: said here only when there is no such row to read it in
  if(r&&r.error)setTimeout(()=>{const row=((live&&live.starts)||[]).find(i=>i.key===key);startsSaid(row&&row.error?'':'✗ '+r.error)},1500);
  load();
}
function startsPost(m){
  startsAsked=m.key||'';startsBusy.add(startsAsked);
  // the answer that never comes must not leave the buttons dead
  setTimeout(()=>{if(startsBusy.delete(m.key))startsDraw((live&&live.starts)||[])},30000);
  if(native){post(m);return}
  fetch('api/starts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)})
    .then(r=>r.json()).then(j=>startsAnswered(j||{})).catch(e=>startsAnswered({error:String(e)}));
}
/** What a held start was asked with, as 新規 keeps a draft (00-core.js): put back when the start is taken back. */
function startsDraft(i){
  return {t:i.text||'',files:(i.attachments||[]).slice(),o:{dir:i.dir||'',agent:i.agent||'',model:i.model||'',effort:i.effort||'',chrome:!!i.chrome,mode:i.mode||'',wt:!!i.worktree,par:1,wtcmd:''}};
}
function startsRowHtml(i,now){
  const due=i.sendAt<=now,first=String(i.text||'').trim().split('\n')[0].slice(0,120);
  const opts=[i.model,i.effort,i.mode,i.worktree?'worktree':'',i.chrome?'chrome':'',(i.attachments||[]).length?t('添付{n}',{n:i.attachments.length}):''].filter(Boolean).join(' · ');
  const when=i.error?t('{time} の開始',{time:clock(i.sendAt,now)}):i.going?t('起動中…'):due?t('{time}(まもなく)',{time:clock(i.sendAt,now)}):clock(i.sendAt,now);
  const busy=i.going||startsBusy.has(i.key);
  return '<div class="strow'+(i.error?' bad':'')+(i.going?' going':'')+'" data-key="'+esc(i.key)+'">'
    +'<div class="stline"><span class="stwhen" title="'+esc(new Date(i.sendAt).toLocaleString(LANG==='en'?'en-US':'ja-JP'))+'">'+(i.error?'✗ ':'')+esc(when)+'</span>'
    +'<span class="stwho" title="'+esc(i.dir||'')+(opts?' · '+esc(opts):'')+'">'+esc(i.agent)+(i.dir?' · '+esc(short(i.dir)):'')+'</span>'
    +'<span class="stacts"><button class="mini stnow" type="button"'+(busy?' disabled':'')+' title="'+t('時刻を待たずに、いま始めます')+'">'+(i.error?t('もう一度開始'):t('今すぐ開始'))+'</button>'
    +'<button class="mini stcancel" type="button"'+(busy?' disabled':'')+' title="'+t('この予約をやめます。依頼文は「新規」の入力欄が空なら戻します')+'">'+t('取り消す')+'</button></span></div>'
    +'<div class="sttext" title="'+esc(String(i.text||'').slice(0,600))+'">'+esc(first||t('(添付のみ)'))+'</div>'
    +(i.error?'<div class="sterr">'+esc(i.error)+'</div>':'')
    +'</div>';
}
function startsDraw(list){
  const box=$('#starts');if(!box)return;
  const L=Array.isArray(list)?list:[],now=Date.now();
  // a start that is gone from the list was started or taken back: its buttons are no longer waited on
  for(const k of [...startsBusy])if(!L.some(i=>i.key===k))startsBusy.delete(k);
  box.hidden=!L.length&&!startsMsg;
  if(box.hidden){box.innerHTML=''}
  else{
    box.innerHTML=(L.length?'<div class="sthead"><b>'+t('予約した起動')+'</b><span class="n">'+L.length+'</span><span class="dim sthint">'+t('Rally を開いている間に、時刻が来たら始めます')+'</span></div>':'')
      +L.map(i=>startsRowHtml(i,now)).join('')+(startsMsg?'<div class="stsaid" role="status">'+esc(startsMsg)+'</div>':'');
    for(const row of box.querySelectorAll('.strow')){
      const i=L.find(x=>x.key===row.dataset.key);if(!i)continue;
      const nb=row.querySelector('.stnow'),cb=row.querySelector('.stcancel');
      if(nb)nb.onclick=()=>{startsPost({type:'starts',now:true,key:i.key});startsSaid(t('▶ 起動を頼みました。始まるとカードが作業中の列に出ます'));setTimeout(load,2500);setTimeout(load,8000)};
      if(cb)cb.onclick=()=>{startsPost({type:'starts',cancel:true,key:i.key});
        // nothing typed is lost: the words go back to 新規's box when it holds none
        const d=startsDraft(i),nt=panelKey==='new'?$('#ntext'):null;let back=false;
        if(nt&&!(nt.value||'').trim()&&!attachPaths($('#mbody')).length){if(typeof newOptsSet==='function')newOptsSet(d.o);draftShow('new',$('#mbody'),nt,d);back=true}
        else if(!nt&&draftEmpty(draftGet('new'))){draftSet('new',d);back=true}
        startsSaid(back?t('起動の予約を取り消しました。依頼文は「新規」に戻してあります'):t('起動の予約を取り消しました'));setTimeout(load,400)};
    }
  }
  {const ns=startsNotices(L,now);if(native)for(const n of ns)post(n)}
  // 新規 still says "held for 14:30": not once that start has been made, or taken back (its row, if it failed, says the rest)
  if(typeof newRun!=='undefined'&&newRun&&newRun.phase==='held'&&newRun.key&&now-newRun.at>3000&&!L.some(i=>i.key===newRun.key&&!i.error)){
    newRun=null;if(panelKey==='new'){const e=$('#nstate');if(e)e.hidden=true;delete $('#mbody').dataset.phase}}
  // a refresh at the next one's time makes the start (the app asks for one too; a browser tab has only this),
  // and one that is due or being started is looked at again shortly
  clearTimeout(startsKick);
  const live2=L.filter(i=>!i.error),next=live2.filter(i=>!i.going&&i.sendAt>now).map(i=>i.sendAt).sort((a,b)=>a-b)[0];
  if(live2.some(i=>i.going||i.sendAt<=now))startsKick=setTimeout(load,3000);
  else if(next)startsKick=setTimeout(load,Math.min(next-now+1500,2147000000));
}
