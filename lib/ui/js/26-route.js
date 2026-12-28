/**
 * まとめ役 on the board: the record of where each request went, opened from ⌘K. Requests are written in ⌘K
 * (81-palette.js); what became of each is said at the corner of the screen (lib/launcher/).
 */
const RT_KIND={reply:t('返信'),resume:t('再開'),new:t('新規'),approval:t('承認の返事'),waiting:t('返事待ち'),command:t('コマンド'),error:t('失敗')};
const RT_STATE={sent:t('送った'),queued:t('預けた'),cancelled:t('取り消した'),failed:t('送れなかった'),none:t('送らなかった'),pending:t('未送信'),sending:t('送っています')};
/** 'sonnet' → Sonnet, 'claude-opus-5-6' → Opus 5.6; what is not one of those as it is. */
const rtModel=m=>{const x=/(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?:-(\d{1,2})(?!\d))?)?/i.exec(m||'');
  return x?x[1].charAt(0).toUpperCase()+x[1].slice(1).toLowerCase()+(x[2]?' '+x[2]+(x[3]?'.'+x[3]:''):''):m||''};
function rtLogRowHtml(i){
  const to=[RT_KIND[i.kind]||i.kind,i.title||'',i.dir?short(i.dir):'',rtModel(i.model)].filter(Boolean).join(' · ');
  return '<div class="rtrow"><span class="rtwhen">'+esc(clock(i.at))+'</span><span class="rtstate'+(i.state==='failed'?' bad':'')+'">'+esc(RT_STATE[i.state]||i.state)+'</span>'
    +'<div class="rtreq">'+esc(i.summary||'')+'</div><div class="rtto" title="'+esc(i.dir||'')+'">'+esc(to)+'</div>'+(i.error?'<div class="rterr">'+esc(i.error)+'</div>':'')+'</div>';
}
function rtLogDraw(items){
  const box=$('#mbody .rtlog');if(!box||panelKey!=='rtlog')return;
  box.innerHTML=items.length?items.map(rtLogRowHtml).join(''):'<div class="dim">'+t('まだありません')+'</div>';
}
function rtAnswer(r){if(r&&r.op==='list')rtLogDraw(r.items||[])}
function openRtLog(){
  keepUnsent();   // keep the unsent draft
  $('#mtitle').textContent=t('振り分けの記録');$('#detail').classList.remove('sess');
  $('#mbody').innerHTML='<div class="rtlog"></div>';
  openFor=null;openCard=null;panelKey='rtlog';delete $('#detail').dataset.color;$('#detail').classList.remove('hued');
  $('#detail').hidden=false;document.body.classList.add('withpanel');
  if(native)post({type:'route'});
  else fetch('api/route').then(r=>r.json()).then(j=>rtLogDraw(j.items||[])).catch(()=>rtLogDraw([]));
}
/** A line at the corner of the screen was clicked: its session's card, once it is on the board. */
function openRouted(d){
  const c=(live.cards||[]).find(c=>c.agent==='claude'&&!c.subagent&&(d.session?c.id===d.session:d.short&&String(c.id).startsWith(d.short)));
  if(c)openDetail(c);else flash(t('カードはまだボードに出ていません'));
}
