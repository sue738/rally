// リモートコントロール (RC) chip on a card (00-core.js rcChip): one click turns it on for a running session
// (/remote-control, typed into the session's terminal as any slash command from the panel is), turns it off (the same
// command opens the CLI's dialog; its "Disconnect this session" row is chosen with the arrow keys), or brings a session that
// had it back after the Mac restarted (resumed in the panel's terminal; the CLI's remoteControlAtStartup then connects it).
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
/** Choose "Disconnect this session" in the dialog the typed /remote-control opened; else leave the terminal up for you. */
function rcDisconnect(c,tries){
  const p=typeof panelPty==='function'?panelPty(c):null;
  tries=tries||0;
  if(!p||p.gone){flash(t('ターミナルが閉じたので切断できませんでした'));return}
  const d=rcDialog(p);
  if(!d){
    if(tries<14){setTimeout(()=>rcDisconnect(c,tries+1),300);return}
    if(typeof panelSwitch==='function')panelSwitch('term');
    flash(t('切断の選択肢が見つかりませんでした。ターミナルで選んでください'));return;
  }
  const n=d.dis-d.sel,key=n>=0?'\x1b[B':'\x1b[A';
  for(let i=0;i<Math.abs(n);i++)post({type:'ptyin',id:p.id,data:key});
  setTimeout(()=>{post({type:'ptyin',id:p.id,data:'\r'});toast($('#mbody'),t('▶ リモートコントロールを切断しました'));setTimeout(load,2500)},250);
}
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rcchip[data-rc]');
  if(!b)return;
  e.preventDefault();e.stopPropagation();
  const c=(live.cards||[]).find(x=>x.agent+':'+x.id===b.dataset.k);
  if(!c)return;
  if(!native){flash(t('RC の操作はアプリの中でだけできます'));return}
  openDetail(c,false,{focus:false});
  const act=b.dataset.rc;
  if(act==='on'||act==='off'){
    if(!panelSlash(c,'/remote-control',ok=>{if(!ok)return;if(act==='on')setTimeout(load,2500);else setTimeout(()=>rcDisconnect(c),600)}))flash(t('ターミナルを用意できませんでした'));
    return;
  }
  const go=$('#mbody .mbtns .ptygo');
  if(go)go.click();else flash(t('このセッションは再開できません'));
},true);
