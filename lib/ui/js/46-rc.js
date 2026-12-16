// リモートコントロール (RC) chip on a card (00-core.js rcChip): one click turns it on for a running session
// (/remote-control, typed into the session's terminal as any slash command from the panel is), or brings a session
// that had it back after the Mac restarted (resumed in the panel's terminal; the CLI's remoteControlAtStartup then connects it).
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rcchip[data-rc]');
  if(!b)return;
  e.preventDefault();e.stopPropagation();
  const c=(live.cards||[]).find(x=>x.agent+':'+x.id===b.dataset.k);
  if(!c)return;
  if(!native){flash(t('RC の操作はアプリの中でだけできます'));return}
  openDetail(c,false,{focus:false});
  if(b.dataset.rc==='on'){
    if(!panelSlash(c,'/remote-control',ok=>{if(ok)setTimeout(load,2500)}))flash(t('ターミナルを用意できませんでした'));
    return;
  }
  const go=$('#mbody .mbtns .ptygo');
  if(go)go.click();else flash(t('このセッションは再開できません'));
},true);
