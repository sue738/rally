let viewer=null;
function viewerShell(label,title){
  closeViewer();
  const box=document.createElement('div');box.id='viewer';
  box.innerHTML='<div class="vwin"><div class="vbar"><span class="pp">❯</span><span class="vpath" title="'+esc(title)+'"><bdi dir="ltr">'+esc(label)+'</bdi></span>'
    +'<span class="vtabs"></span><span style="flex:1"></span><button class="vedit" hidden title="'+t('編集 (e)')+'">'+t('編集')+'</button><button class="vfinder" title="'+t('Finder で表示 (o)')+'">Finder</button><button class="vcopy" title="'+t('パスをコピー (y)')+'">'+t('コピー')+'</button><button class="vclose" title="'+t('閉じる (Esc)')+'">✕</button></div>'
    +'<div class="vbody" tabindex="-1"><div class="vempty">'+t('読み込み中…')+'</div></div></div>';
  document.body.appendChild(box);
  box.querySelector('.vclose').onclick=viewerClose;
  box.addEventListener('mousedown',e=>{if(e.target===box){e.preventDefault();viewerClose()}});
  box.querySelector('.vbody').focus({preventScroll:true});
  return box;
}
// 変更をレビュー: every file the session wrote or edited, with its diff, like a PR.
// 全体 / ターンごと: everything against the last commit, or what one turn changed (lib/turns.js): after a second
// "fix it", the whole diff still has the first try in it. The choice is kept for the next review.
let changesScope=(()=>{try{return localStorage.getItem('changesScope')==='turn'?'turn':'all'}catch(e){return 'all'}})();
function openChanges(c){
  const box=viewerShell(t('変更')+' · '+(c.title||short(c.project)),c.project||'');
  box.querySelector('.vfinder').hidden=true;box.querySelector('.vcopy').hidden=true;
  viewer={box,path:null,changes:c.agent+':'+c.id,data:null,tab:'',at:0,back:document.activeElement,scope:changesScope,turnN:0};
  changesFetch();
}
// turnN 0 follows the newest turn; a number stays on that turn
function changesFetch(){
  if(!viewer||!viewer.changes)return;
  const k=viewer.changes,i=k.indexOf(':'),agent=k.slice(0,i),session=k.slice(i+1);
  const turn=viewer.scope==='turn'?String(viewer.turnN||'last'):'';
  if(native)post({type:'changes',agent,session,...(turn?{turn}:{})});
  else fetch('api/changes?agent='+encodeURIComponent(agent)+'&session='+encodeURIComponent(session)+(turn?'&turn='+encodeURIComponent(turn):'')).then(r=>r.json()).then(j=>window.__kanban.changes(j)).catch(e=>window.__kanban.changes({agent,session,files:[],error:String(e)}));
}
function changesScopeSet(s){
  if(!viewer||!viewer.changes||viewer.scope===s)return;
  viewer.scope=changesScope=s;try{localStorage.setItem('changesScope',s)}catch(e){}
  changesReload(0);
}
function changesTurnStep(d){
  const tn=viewer&&viewer.changes&&viewer.scope==='turn'&&viewer.data&&viewer.data.turn;if(!tn||!tn.of)return;
  const n=Math.max(1,Math.min(tn.of,tn.n+d));if(n===tn.n)return;
  changesReload(n);
}
function changesReload(n){
  viewer.turnN=n;viewer.at=0;viewer.data=null;
  const body=viewer.box.querySelector('.vbody');if(body)body.innerHTML='<div class="vempty">'+t('読み込み中…')+'</div>';
  changesFetch();
}
function changesScopeHtml(j){
  const tn=j.turn;
  return '<span class="vscope"><button data-s="all" class="'+(tn?'':'on')+'" title="'+esc(t('最後のコミット(ブランチなら分かれた所)からの全部 (t)'))+'">'+t('全体')+'</button>'
    +'<button data-s="turn" class="'+(tn?'on':'')+'" title="'+esc(t('あなたの1回の指示のあとに変わった分だけ (t)'))+'">'+t('ターンごと')+'</button></span>'
    +(tn&&tn.of?'<span class="vturn"><button class="vtp" title="'+esc(t('前のターン ([)'))+'"'+(tn.n<=1?' disabled':'')+'>‹</button><span class="vtn">'+t('ターン {n}/{of}',{n:tn.n,of:tn.of})+'</span><button class="vtx" title="'+esc(t('次のターン (])'))+'"'+(tn.n>=tn.of?' disabled':'')+'>›</button></span>':'');
}
function changesWireScope(){
  const tabs=viewer.box.querySelector('.vtabs');
  for(const b of tabs.querySelectorAll('.vscope button'))b.onclick=()=>changesScopeSet(b.dataset.s);
  const p=tabs.querySelector('.vtp'),x=tabs.querySelector('.vtx');if(p)p.onclick=()=>changesTurnStep(-1);if(x)x.onclick=()=>changesTurnStep(1);
}
// what the turn was: your words, when, and what its line numbers are
function turnMeta(j){
  const tn=j.turn,fs_=j.files||[];
  const when=tn.since?new Date(tn.since).toLocaleString(LANG==='en'?'en-US':'ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  const old=fs_.some(f=>f.diff&&!f.now),approx=fs_.some(f=>f.approx);
  return '<div class="vmeta vturnmeta"><div class="vtsaid">'+(tn.text?esc(t('「{s}」',{s:tn.text})):t('最初の指示より前'))+'</div>'
    +esc(when)+' · '+t('編集 {n} 回',{n:tn.edits||0})+' · '
    +(old?t('このターンの前 → 次のターンでまた編集する前。行番号がいまと違うファイルにはコメントを付けられません'):t('このターンの前 → いま · 行をクリックでコメント'))
    +(approx?' · '+t('編集前の中身が記録にないファイルは、編集ごとの差分を並べています'):'')+'</div>';
}
function renderChanges(j){
  if(!viewer||viewer.changes!==j.agent+':'+j.session)return;
  // a late answer for the other scope, or a turn stepped past
  if(!j.error&&!!j.turn!==(viewer.scope==='turn'))return;
  if(j.turn&&viewer.turnN&&j.turn.of&&j.turn.n!==viewer.turnN)return;
  viewer.data=j;
  const body=viewer.box.querySelector('.vbody');
  const fs_=j.files||[];
  const tabs=viewer.box.querySelector('.vtabs');
  let a=0,d=0;for(const f of fs_){a+=f.added||0;d+=f.removed||0}
  tabs.innerHTML=changesScopeHtml(j)+(fs_.length?'<span class="vsum">'+t('{n} ファイル',{n:fs_.length})+' <span class="da">+'+a+'</span> <span class="dd">−'+d+'</span></span>':'');
  changesWireScope();
  if(j.error||!fs_.length){body.innerHTML='<div class="vempty">'+esc(j.error||(j.turn?t('このセッションには、Edit / Write でファイルを変えたターンがありません'):t('このセッションが Edit / Write で触ったファイルはありません')))+'</div>';return}
  const roots=(j.roots||[]).map(r=>esc(shortHome(r.root))+(r.branch?' <span class="vbr">'+esc(r.branch)+'</span>':'')).join(' · ');
  // in a past turn, a file edited again later has that time's line numbers: no comments on them (they would point wrong)
  const at=(f,i)=>j.turn&&!f.now?null:i;
  body.innerHTML=(j.turn?turnMeta(j):'<div class="vmeta">'+roots+' · '+((j.roots||[]).some(r=>r.since)?t('{since} から分かれた所からの差分',{since:esc(((j.roots||[]).find(r=>r.since)||{}).since)}):t('最後のコミットからの差分'))+t('(同じファイルを他で変えた分も含みます) · 行をクリックでコメント')+'</div>')
    +'<div class="vfiles">'+fs_.map((f,i)=>'<button class="vf" data-i="'+i+'"><span class="vfn">'+esc(f.path.split('/').pop())+'</span><span class="vfd">'+esc(relDir(f))+'</span>'
      +(f.outside?'<span class="tag">'+t('ホーム外')+'</span>':f.secret?'<span class="tag">'+t('鍵・認証情報')+'</span>':f.error?'<span class="tag bad">'+t('取得できず')+'</span>':f.deleted?'<span class="tag del">'+(LANG==='en'?'Deleted':'削除')+'</span>':f.ignored?'<span class="tag">'+t('git が無視')+'</span>':(f.untracked||f.created)?'<span class="tag new">'+t('新規')+'</span>':f.committed?'<span class="tag">'+t('コミット済み')+'</span>':f.approx?'<span class="tag">'+t('編集ごと')+'</span>':f.git===false?'<span class="tag">'+t('git 外')+'</span>':'')
      +'<span class="da">+'+(f.added||0)+'</span><span class="dd">−'+(f.removed||0)+'</span></button>').join('')+'</div>'
    +fs_.map((f,i)=>'<section class="vsec" data-i="'+i+'"><div class="vsh"><a class="fpath" href="#" data-p="'+esc(f.path)+'" title="'+esc(f.path)+'">'+esc(relPath(f))+'</a>'
      +'<span class="da">+'+(f.added||0)+'</span><span class="dd">−'+(f.removed||0)+'</span></div>'
      +(f.diff?diffRender(f.diff,true,at(f,i)):'<div class="vempty">'+(f.outside?t('ホームの外なので表示しません'):f.secret?t('鍵・認証情報なので表示しません'):f.error?esc(f.error):f.deleted?t('このファイルは削除されています'):f.ignored?t('git が無視するファイルなので中身は表示しません'):f.committed?t('差分なし(コミット済み)'):f.git===false?t('git の管理外です'):t('差分なし'))+'</div>')+'</section>').join('');
  for(const b of body.querySelectorAll('.vf'))b.onclick=()=>changesGo(+b.dataset.i);
  // a click on a line comments on it, unless it ended a text selection
  body.onclick=e=>{const sp=e.target&&e.target.closest&&e.target.closest('.dl');if(!sp)return;
    const s=window.getSelection&&window.getSelection();if(s&&String(s)&&!s.isCollapsed)return;openNote(sp)};
  if(!viewer.box.querySelector('.vnotes')){
    const bar=document.createElement('div');bar.className='vnotes';bar.hidden=true;
    bar.innerHTML='<span class="vncount"></span><span class="toast"></span><span style="flex:1"></span><button class="vnsend" title="'+t('コメントを1通のメッセージにしてこのセッションへ送ります (⌘Enter)')+'">'+t('まとめて送る')+'</button>';
    bar.querySelector('.vnsend').onclick=sendNotes;
    viewer.box.querySelector('.vwin').appendChild(bar);
  }
  drawNotes();
  if(typeof reviewDraw==='function')reviewDraw(j);
  viewer.at=viewer.at||0;
  if(viewer.at)changesGo(viewer.at);
}
// rel (lib/changes.js withRel): the path in its repository, also when the project is reached through a symlink
function relPath(f){return f.rel||(f.root&&f.path.startsWith(f.root+'/')?f.path.slice(f.root.length+1):shortHome(f.path))}
function relDir(f){const r=relPath(f);const k=r.lastIndexOf('/');return k>0?r.slice(0,k):''}
function changesGo(i){
  if(!viewer||!viewer.changes||!viewer.data)return;
  const n=(viewer.data.files||[]).length;if(!n)return;
  viewer.at=Math.max(0,Math.min(n-1,i));
  const sec=viewer.box.querySelector('.vsec[data-i="'+viewer.at+'"]');if(sec)sec.scrollIntoView({block:'start'});
  for(const b of viewer.box.querySelectorAll('.vf'))b.classList.toggle('on',+b.dataset.i===viewer.at);
}
function openViewer(p){
  if(!p)return;
  // from the review, Esc returns to it
  const from=viewer&&viewer.changes&&viewer.data?{changes:viewer.changes,data:viewer.data,at:viewer.at,back:viewer.back,scope:viewer.scope,turnN:viewer.turnN}:null;
  const back0=viewer?viewer.back:document.activeElement;
  const box=viewerShell(shortHome(p),p);
  viewer={box,path:p,data:null,tab:'',back:back0,from};
  box.querySelector('.vfinder').onclick=()=>{if(native)post({type:'reveal',path:p})};
  box.querySelector('.vcopy').onclick=()=>{navigator.clipboard.writeText(p);const b=box.querySelector('.vcopy');b.textContent=t('コピーしました');setTimeout(()=>{b.textContent=t('コピー')},1200)};
  if(native)post({type:'view',path:p});
  else fetch('api/view?path='+encodeURIComponent(p)).then(r=>r.json()).then(j=>window.__kanban.viewed(j)).catch(e=>window.__kanban.viewed({path:p,error:String(e)}));
}
function viewIsHtml(j){return !!j&&j.kind==='text'&&/\.(html?|xhtml)$/i.test(String(j.path||j.name||''))}
function viewIsCsv(j){return !!j&&j.kind==='text'&&/\.(csv|tsv)$/i.test(String(j.path||j.name||''))}
// RFC 4180: quoted fields hold the delimiter, quotes ("" is one) and line breaks
function csvParse(text,delim){
  const rows=[];let row=[],f='',q=false,i=0;const s=String(text||'').replace(/^\uFEFF/,'');
  for(;i<s.length;i++){const c=s[i];
    if(q){if(c==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"'&&f==='')q=true;
    else if(c===delim){row.push(f);f=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(f);f='';rows.push(row);row=[]}
    else f+=c}
  if(f!==''||row.length)row.push(f),rows.push(row);
  return rows;
}
const CSV_ROWS=1000;
function csvTable(j){
  const delim=/\.tsv$/i.test(String(j.path||j.name||''))?'\t':',';
  const all=csvParse(j.text,delim);if(!all.length)return '<div class="vempty">'+t('空のファイルです')+'</div>';
  const head=all[0],rows=all.slice(1,CSV_ROWS+1),n=Math.max(...all.slice(0,CSV_ROWS+1).map(r=>r.length));
  const num=c=>rows.length>0&&rows.every(r=>r[c]==null||r[c]===''||/^[-+]?[\d,]*\.?\d+%?$/.test(r[c].trim()));
  const al=[];for(let c=0;c<n;c++)al.push(num(c)?' class="num"':'');
  const cell=(tag,r,i)=>'<'+tag+al[i]+'>'+esc(r[i]==null?'':r[i])+'</'+tag+'>';
  const line=(tag,r)=>{let h='';for(let i=0;i<n;i++)h+=cell(tag,r,i);return '<tr>'+h+'</tr>'};
  return '<div class="vcsv"><table><thead>'+line('th',head)+'</thead><tbody>'+rows.map((r,k)=>line('td',r)).join('')+'</tbody></table></div>'
    +'<div class="vmeta">'+t('{n} 行 × {c} 列',{n:all.length-1,c:n})+(all.length-1>CSV_ROWS?' · '+t('先頭 {n} 行だけ表示 (全体はソース)',{n:CSV_ROWS}):'')+'</div>';
}
function viewTabs(j){
  const tb=[];
  // an HTML page is shown as the page, its source one tab over (reading markup to see a page is no way to look at it)
  if(j.kind==='md'||viewIsHtml(j)||viewIsCsv(j))tb.push(['preview',t('プレビュー')]);
  if(j.kind==='md'||j.kind==='text')tb.push(['source',t('ソース')]);
  if(j.git&&!j.untracked&&(j.kind==='md'||j.kind==='text')){
    let a=0,d=0;for(const l of String(j.diff||'').split('\n')){if(l[0]==='+'&&!l.startsWith('+++'))a++;else if(l[0]==='-'&&!l.startsWith('---'))d++}
    tb.push(['diff',t('差分')+(a||d?' <span class="da">+'+a+'</span> <span class="dd">−'+d+'</span>':'')]);
  }
  return tb;
}
function viewShow(tab){
  if(!viewer||!viewer.data||viewer.changes||viewer.edit)return;
  const j=viewer.data,body=viewer.box.querySelector('.vbody');
  const tabs=viewTabs(j);
  if(!tabs.some(t=>t[0]===tab))tab=tabs.length?tabs[0][0]:'';
  viewer.tab=tab;
  viewer.box.querySelector('.vtabs').innerHTML=tabs.map((t,i)=>'<button data-t="'+t[0]+'" class="'+(t[0]===tab?'on':'')+'" title="'+(i+1)+'">'+t[1]+'</button>').join('');
  for(const b of viewer.box.querySelectorAll('.vtabs button'))b.onclick=()=>viewShow(b.dataset.t);
  {const eb=viewer.box.querySelector('.vedit');if(eb){eb.hidden=!viewEditable(j);eb.onclick=viewEdit}}
  const meta='<div class="vmeta">'+(j.size!=null?(j.size<1024?j.size+' B':Math.round(j.size/1024)+' KB'):'')+(j.mtime?' · '+t('{ago}前に更新',{ago:ago(Math.max(0,Math.round((Date.now()-j.mtime)/1000)))}):'')+(j.untracked?' · '+t('git 未追跡'):'')+(j.truncated?' · '+t('先頭 2MB だけ'):'')+'</div>';
  if(j.error){body.innerHTML='<div class="vempty">'+esc(j.error)+'</div>';return}
  if(j.kind==='image'){body.innerHTML=meta+'<div class="vimg"><img src="'+esc(j.data||'')+'" alt=""></div>';return}
  if(j.kind==='binary'){body.innerHTML=meta+'<div class="vempty">'+t('テキストではないので表示できません(Finder で開いてください)')+'</div>';return}
  if(tab==='preview'&&viewIsHtml(j)){
    // in a sandbox with no origin of its own: its scripts run, but it reaches neither the board nor its storage
    body.innerHTML=meta+'<iframe class="vhtml" sandbox="allow-scripts allow-popups" referrerpolicy="no-referrer"></iframe>';
    const f=body.querySelector('iframe.vhtml');if(f)f.srcdoc=String(j.text||'');
  }
  else if(tab==='preview'&&viewIsCsv(j))body.innerHTML=meta+csvTable(j);
  else if(tab==='preview')body.innerHTML=meta+'<div class="md">'+mdRender(j.text)+'</div>';
  else if(tab==='diff')body.innerHTML=meta+diffRender(j.diff);
  else{const lines=String(j.text||'').split('\n');const w=String(lines.length).length;
    body.innerHTML=meta+'<pre class="vsrc">'+lines.map((l,i)=>'<span class="ln">'+String(i+1).padStart(w,' ')+'</span>'+esc(l)).join('\n')+'</pre>'}
  body.scrollTop=0;
}
// 編集: a text file, whole, edited in place and saved back. lib/view.js write() refuses what read() would not show,
// a file changed since it was read (mtime), and a JSON file the edit would break.
function viewEditable(j){return !!j&&!j.error&&(j.kind==='text'||j.kind==='md')&&!j.truncated&&typeof j.text==='string'}
function viewEdit(){
  if(!viewer||viewer.changes||viewer.edit||!viewEditable(viewer.data))return;
  const j=viewer.data,body=viewer.box.querySelector('.vbody');
  viewer.box.querySelector('.vtabs').innerHTML='';viewer.box.querySelector('.vedit').hidden=true;
  body.classList.add('editing');
  body.innerHTML='<textarea class="vta" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="'+t('編集')+'"></textarea>'
    +'<div class="vebar"><span class="vemsg" role="status"></span><span style="flex:1"></span><button class="vecancel">'+t('やめる Esc')+'</button><button class="vesave">'+t('保存 ⌘S')+'</button></div>';
  const ta=body.querySelector('.vta');ta.value=j.text;
  viewer.edit={ta,msg:body.querySelector('.vemsg'),text:j.text,armed:false,saving:false};
  // a further keystroke takes back a pending 「もう一度 Esc」
  ta.oninput=()=>{const ed=viewer&&viewer.edit;if(ed&&ed.armed){ed.armed=false;viewEditMsg('')}};
  body.querySelector('.vesave').onclick=viewSave;
  body.querySelector('.vecancel').onclick=viewEditEsc;
  ta.focus({preventScroll:true});try{ta.setSelectionRange(0,0)}catch(e){}
}
function viewEditMsg(s,bad){const ed=viewer&&viewer.edit;if(!ed)return;ed.msg.textContent=s;ed.msg.classList.toggle('bad',!!bad)}
function viewEditDirty(){const ed=viewer&&viewer.edit;return !!ed&&ed.ta.value!==ed.text}
function viewEditLeave(){
  if(!viewer||!viewer.edit)return;
  viewer.edit=null;const body=viewer.box.querySelector('.vbody');body.classList.remove('editing');
  viewShow(viewer.tab);body.focus({preventScroll:true});
}
// Esc: unchanged, out at once; changed, a second Esc is needed to throw the changes away (no dialog)
function viewEditEsc(){
  const ed=viewer&&viewer.edit;if(!ed||ed.saving)return;
  if(!viewEditDirty()||ed.armed){viewEditLeave();return}
  ed.armed=true;viewEditMsg(t('もう一度 Esc で変更を捨てます'),true);
}
function viewSave(){
  const ed=viewer&&viewer.edit;if(!ed||ed.saving)return;
  ed.saving=true;ed.armed=false;ed.ta.readOnly=true;viewEditMsg(t('保存中…'));
  const m={path:viewer.path,text:ed.ta.value,mtime:viewer.data.mtime};
  if(native)post({type:'save',...m});
  else fetch('api/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)}).then(r=>r.json())
    .then(j=>window.__kanban.saved({...j,path:(j&&j.path)||m.path})).catch(e=>window.__kanban.saved({path:m.path,error:String(e)}));
}
// ✕ or a click outside while editing with changes: asked once, inline, as Esc is
function viewerClose(){
  const ed=viewer&&viewer.edit;
  if(ed&&viewEditDirty()&&!ed.armed){ed.armed=true;viewEditMsg(t('もう一度 ✕ で変更を捨てて閉じます'),true);return}
  closeViewer();
}
function closeViewer(){if(!viewer)return;const {box,back,from}=viewer;viewer=null;box.remove();
  if(from){const [agent,...rest]=from.changes.split(':');const b=viewerShell(t('変更'),"");b.querySelector('.vfinder').hidden=true;b.querySelector('.vcopy').hidden=true;
    viewer={box:b,path:null,changes:from.changes,data:null,tab:'',at:from.at,back:from.back,scope:from.scope||'all',turnN:from.turnN||0};
    const c=(live.cards||[]).find(x=>x.agent+':'+x.id===from.changes);b.querySelector('.vpath bdi').textContent=t('変更')+' · '+(c?(c.title||short(c.project)):'');
    renderChanges({...from.data,agent,session:rest.join(':')});return}
  if(back&&back.focus&&document.contains(back)&&!back.closest('[hidden]'))back.focus({preventScroll:true});else focusHome(openFor)}
window.__kanban.changes=function(j){renderChanges(j||{})};
window.__kanban.viewed=function(j){if(!viewer||!j||j.path!==viewer.path)return;viewer.data=j;viewShow(viewer.tab)};
// a save answered: the text stays in the box on a refusal; saved, the viewer shows what is on disk now
window.__kanban.saved=function(j){
  const ed=viewer&&viewer.edit;if(!ed||!j||j.path!==viewer.path)return;
  ed.saving=false;ed.ta.readOnly=false;
  if(j.error){viewEditMsg(j.error,true);return}
  viewer.data=j;viewEditLeave();flash(t('保存しました'));
};
// the viewer has the keys while it is open
document.addEventListener('keydown',e=>{
  // editing: ⌘S saves, Esc leaves; every other key is the text's (no viewer or board key fires from it)
  if(viewer&&viewer.edit){
    if(e.isComposing||e.keyCode===229){e.stopImmediatePropagation();return}
    if(e.metaKey&&!e.ctrlKey&&!e.altKey&&String(e.key).toLowerCase()==='s'){e.preventDefault();e.stopImmediatePropagation();viewSave();return}
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();viewEditEsc();return}
    if(!e.metaKey&&!e.ctrlKey)e.stopImmediatePropagation();
    return;
  }
  if(viewer&&viewer.changes&&e.metaKey&&e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();e.stopImmediatePropagation();sendNotes();return}
  if(viewer&&e.target&&e.target.tagName==='TEXTAREA'&&viewer.box.contains(e.target))return;
  if(!viewer||pal||e.isComposing||e.metaKey||e.ctrlKey||e.altKey)return;
  const k=e.key,body=viewer.box.querySelector('.vbody');
  const tabs=viewer.data&&!viewer.changes?viewTabs(viewer.data):[];
  let done=true;
  if(k==='Escape'||k==='q')closeViewer();
  else if(viewer.changes&&(k==='n'||k==='p'))changesGo(viewer.at+(k==='n'?1:-1));
  else if(viewer.changes&&k==='D')closeViewer();
  else if(viewer.changes&&k==='c')noteHere();
  else if(viewer.changes&&k==='t')changesScopeSet(viewer.scope==='turn'?'all':'turn');
  else if(viewer.changes&&(k==='['||k===']'))changesTurnStep(k===']'?1:-1);
  else if(viewer.changes&&k==='Enter'){const f=viewer.data&&(viewer.data.files||[])[viewer.at];if(f)openViewer(f.path)}
  else if(/^[1-3]$/.test(k)&&tabs[+k-1])viewShow(tabs[+k-1][0]);
  else if(k==='Tab'&&tabs.length){const i=tabs.findIndex(t=>t[0]===viewer.tab);viewShow(tabs[(i+(e.shiftKey?-1:1)+tabs.length)%tabs.length][0])}
  else if(k==='j'||k==='ArrowDown')body.scrollBy({top:60});
  else if(k==='k'||k==='ArrowUp')body.scrollBy({top:-60});
  else if(k===' '||k==='PageDown'||k==='d')body.scrollBy({top:(e.shiftKey?-1:1)*body.clientHeight*.85});
  else if(k==='PageUp'||k==='u')body.scrollBy({top:-body.clientHeight*.85});
  else if(k==='g')body.scrollTop=0;
  else if(k==='G')body.scrollTop=body.scrollHeight;
  else if(k==='o')viewer.box.querySelector('.vfinder').click();
  else if(k==='y')viewer.box.querySelector('.vcopy').click();
  else if(k==='e'&&!viewer.changes&&viewEditable(viewer.data))viewEdit();
  // swallow everything else so the board behind does not act on it
  else if(k.length===1||k==='Tab'||k==='Enter'||k==='Backspace')done=true;
  else done=false;
  if(done){e.preventDefault();e.stopImmediatePropagation()}
},true);

