// リモートコントロール (RC) chip on a card (00-core.js rcChip): one click turns it on for a running session
// (/remote-control, typed into the session's terminal as any slash command from the panel is), turns it off (the same
// command opens the CLI's dialog; its "Disconnect this session" row is chosen with the arrow keys), or brings a session that
// had it back after the Mac restarted (resumed; the CLI's remoteControlAtStartup then connects it). The terminal stays out
// of sight and the panel stays closed; it opens only when the terminal asks something.
/** The options of the /remote-control dialog on the terminal's screen, in order, and which one is selected. null: no dialog. */
function rcDialog(p){
  const b=p.xt.buffer.active,top=b.baseY||0,rows=p.xt.rows||24,opts=[];let sel=-1;
  const OPT=/^(Show QR code|Hide QR code|QR code|Copy session link|Disconnect this session|Continue)/i;
  for(let i=top;i<Math.min(b.length,top+rows);i++){
    const ln=b.getLine(i);if(!ln)continue;
    const raw=ln.translateToString(true).replace(/\s+$/,'');
    const text=raw.replace(/^[\s│|]*[❯›>]?\s*(\d+\.\s*)?/,'').trim();
    if(!OPT.test(text))continue;
    if(/^[\s│|]*[❯›>]\s/.test(raw))sel=opts.length;
    opts.push(text);
  }
  const dis=opts.findIndex(x=>/^Disconnect this session/i.test(x));
  return dis<0?null:{opts,sel:sel<0?0:sel,dis};
}
/** The session's terminal, one already open or else one started out of sight: RC is switched without opening the panel. */
function rcTerm(c){
  const have=panelPty(c);
  if(have)return have;
  let box=document.getElementById('rchost');
  if(!box){box=document.createElement('div');box.id='rchost';box.setAttribute('aria-hidden','true');box.style.cssText='position:absolute;left:-10000px;top:0;width:900px;height:500px;overflow:hidden';document.body.appendChild(box)}
  const running=c.alive&&c.aliveKind==='background';
  ptyOpen(running?'attach':'resume',{host:box,session:running?(c.aliveShort||c.id).slice(0,8):c.id,full:c.id,label:ptyLabel(c),cwd:c.project||'',focus:false});
  return panelPty(c);
}
/** Something needs you in that terminal: open the card on it. */
function rcShow(c){openDetail(c,false,{view:'term'});panelSwitch('term')}
function rcToggle(c,act){
  // a session in someone's own terminal cannot be typed into from here
  if(!panelTermOK(c)||(c.alive&&c.aliveKind==='interactive'&&!panelPty(c))){flash(t('ターミナルを用意できませんでした'));return}
  const p=rcTerm(c);
  if(!p){flash(t('ターミナルを用意できませんでした'));return}
  if(act==='resume'){
    flash(t('再開してリモートコントロールにつないでいます…'));
    // a resume that stops to ask (trust, how to resume a long one) must not wait out of sight
    ptyWhenReady(p,q=>{if(ptyAsking(q)){rcShow(c);flash(t('ターミナルが入力を待っています。確かめてから、もう一度押してください'))}else setTimeout(load,2500)},1500,()=>rcShow(c));
    return}
  flash(act==='on'?t('リモートコントロールをつないでいます…'):t('リモートコントロールを切断しています…'));
  ptyWhenReady(p,q=>{
    const ib=ptyInputBox(q);
    if(ptyAsking(q)||(ib&&(ib.bash||ib.text))){rcShow(c);flash(t('ターミナルが入力を待っています。確かめてから、もう一度押してください'));return}
    post({type:'ptyin',id:q.id,data:'/remote-control\r'});
    if(act==='on')setTimeout(load,2500);else setTimeout(()=>rcDisconnect(c),600);
  },300,()=>{rcShow(c);flash(t('ターミナルが応答しないので送っていません。ターミナルで直接打ってください'))});
}
/** Choose "Disconnect this session" in the dialog the typed /remote-control opened; else leave the terminal up for you. */
function rcDisconnect(c,tries){
  const p=typeof panelPty==='function'?panelPty(c):null;
  tries=tries||0;
  if(!p||p.gone){flash(t('ターミナルが閉じたので切断できませんでした'));return}
  const d=rcDialog(p);
  if(!d){
    if(tries<14){setTimeout(()=>rcDisconnect(c,tries+1),300);return}
    rcShow(c);
    flash(t('切断の選択肢が見つかりませんでした。ターミナルで選んでください'));return;
  }
  const n=d.dis-d.sel,key=n>=0?'\x1b[B':'\x1b[A';
  for(let i=0;i<Math.abs(n);i++)post({type:'ptyin',id:p.id,data:key});
  setTimeout(()=>{post({type:'ptyin',id:p.id,data:'\r'});flash(t('▶ リモートコントロールを切断しました'));setTimeout(load,2500)},250);
}
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rcchip[data-rc]');
  if(!b)return;
  e.preventDefault();e.stopPropagation();
  const c=(live.cards||[]).find(x=>x.agent+':'+x.id===b.dataset.k);
  if(!c)return;
  if(!native){flash(t('RC の操作はアプリの中でだけできます'));return}
  rcToggle(c,b.dataset.rc);
},true);
