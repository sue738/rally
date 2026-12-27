/**
 * The launcher's box (app/Sources/Rally/Launcher.swift shows it over whatever you are in). Enter with nothing picked:
 * まとめ役 chooses where the request goes. ↓ / ↑ pick a past session, Enter sends it there and no model is asked.
 * Nothing is ever picked for you: not the first hit, not the row under the pointer.
 * The candidates are lib/recall.js's entries, searched here in memory.
 */
const BX_ROWS=6,BX_DRAFT='launcherdraft';
const bxPost=m=>{const h=typeof window!=='undefined'&&window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.launcher;if(h)h.postMessage(m)};
const bxNorm=s=>String(s||'').normalize('NFKC').toLowerCase();
const bxStop=new Set(['確認','対応','修正','追加','作成','実装','調査','変更','作業','今日','内容','相談','する','して','the','and','for','with','this','that','please']);
/** The words of a request to look for: runs of latin, katakana and kanji; a part with none is looked for whole. */
function bxWords(q){
  const out=[];
  for(const part of bxNorm(q).split(/[\s、。,.!?！？「」()]+/).filter(Boolean)){
    const got=part.match(/[a-z0-9_.-]{2,}|[ァ-ヶー]{2,}|[一-龠々]{2,}/g);
    if(got)out.push(...got);else if(part.length>=2||/[一-龠]/.test(part))out.push(part);
  }
  const uniq=[...new Set(out)],kept=uniq.filter(w=>!bxStop.has(w));
  return (kept.length?kept:uniq).slice(0,12);
}
const bxFolder=d=>String(d||'').replace(/\/+$/,'').split('/').pop()||'';
const bxPrep=items=>(items||[]).map(i=>({...i,T:bxNorm(i.title),F:bxNorm(bxFolder(i.dir)),S:bxNorm(i.said)}));
/** The entries a request is most likely about: a rarer word weighs more, the title more than what was said; then the newest. */
function bxMatch(list,q,n=BX_ROWS){
  const words=bxWords(q);if(!words.length)return [];
  const at=words.map(w=>list.map(i=>(i.T.includes(w)?5:0)+(i.F.includes(w)?3:0)+(i.S.includes(w)?1:0)));
  const df=at.map(row=>row.reduce((c,x)=>c+(x?1:0),0));
  // a word nearly every session has says nothing, unless it is all there is
  const rare=df.map(c=>c>0&&(list.length<8||c<=list.length*.4));
  const use=words.length===1||!rare.some(Boolean)?df.map(c=>c>0):rare;
  return list.map((i,k)=>{let s=0;for(let w=0;w<words.length;w++)if(use[w])s+=at[w][k]*Math.log(1+list.length/df[w]);return {i,s}})
    .filter(x=>x.s>0).sort((a,b)=>b.s-a.s||b.i.t-a.i.t).slice(0,n).map(x=>x.i);
}
function bxWhen(ms,now){
  const m=Math.floor((now-ms)/60000);
  if(m<1)return t('たった今');if(m<60)return t('{n}分前',{n:m});if(m<1440)return t('{n}時間前',{n:Math.floor(m/60)});
  if(m<1440*14)return t('{n}日前',{n:Math.floor(m/1440)});
  const d=new Date(ms);return (d.getMonth()+1)+'/'+d.getDate();
}
/** What a key does: 'submit', 'close', 'down', 'up', or null (the box's own). `composing`: an IME conversion is open. */
function bxKey(e,{composing,picked,value,caret}){
  // the Enter that commits a conversion, and the arrows and Esc inside one, are the IME's
  if(composing||e.isComposing||e.keyCode===229)return null;
  if(e.key==='Enter')return e.shiftKey||e.metaKey||e.altKey||e.ctrlKey?null:'submit';
  if(e.key==='Escape')return 'close';
  if(e.shiftKey||e.metaKey||e.altKey||e.ctrlKey)return null;
  if(e.key==='ArrowDown')return !picked&&String(value||'').slice(caret||0).includes('\n')?null:'down';
  if(e.key==='ArrowUp')return picked?'up':null;
  return null;
}

let bxList=[],bxShown=[],bxSel='',bxComposing=false,bxTall=0;
const bxEl=id=>document.getElementById(id);
function bxDraftSave(){try{const v=bxEl('q').value;if(v)localStorage.setItem(BX_DRAFT,v);else localStorage.removeItem(BX_DRAFT)}catch(e){}}
/** The window is as tall as what is in it. */
function bxFit(){
  const q=bxEl('q');if(q.style){q.style.height='auto';q.style.height=Math.min(174,q.scrollHeight||62)+'px'}
  const h=bxEl('box').offsetHeight||0;if(h!==bxTall){bxTall=h;bxPost({type:'size',of:'box',h})}
}
function bxDraw(){
  const hits=bxEl('hits'),now=Date.now();
  hits.hidden=!bxShown.length;
  hits.innerHTML=bxShown.map(i=>'<div class="hit" role="option" data-id="'+bxEsc(i.id)+'" aria-selected="'+(i.id===bxSel)+'"><b>'+bxEsc(i.title)+'</b><span>'+bxEsc([bxFolder(i.dir),bxWhen(i.t,now)].filter(Boolean).join(' · '))+'</span></div>').join('');
  bxFit();
}
const bxEsc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/** The words changed: a pick made for the old ones is dropped. */
function bxTyped(){bxSel='';bxShown=bxMatch(bxList,bxEl('q').value);bxDraftSave();bxDraw()}
/** New entries from the app. While a row is picked the list stays as it is: it must not move under your Enter. */
function bxItems(items){
  bxList=bxPrep(items);
  if(!bxSel)bxShown=bxMatch(bxList,bxEl('q').value);
  bxDraw();
}
function bxMove(by){
  if(!bxShown.length)return;
  const at=bxShown.findIndex(i=>i.id===bxSel),to=Math.max(-1,Math.min(bxShown.length-1,at+by));
  bxSel=to<0?'':bxShown[to].id;bxDraw();
}
function bxSubmit(){
  const q=bxEl('q'),text=String(q.value||'').trim();if(!text)return;
  const hit=bxSel?bxShown.find(i=>i.id===bxSel):null;
  if(bxSel&&!hit)return;
  bxPost({type:'submit',text,to:hit?{session:hit.id,title:hit.title,dir:hit.dir}:null});
  q.value='';bxSel='';bxShown=[];bxDraftSave();bxDraw();
}
function bxKeydown(e){
  const q=bxEl('q');
  const act=bxKey(e,{composing:bxComposing,picked:!!bxSel,value:q.value,caret:q.selectionEnd});
  if(!act)return;
  e.preventDefault();
  if(act==='submit')bxSubmit();else if(act==='close')bxPost({type:'close'});else bxMove(act==='down'?1:-1);
}
/** Words back in the box (取り消す, or a request that was not sent), above whatever was typed since. */
function bxRestore(text){
  const q=bxEl('q');
  q.value=String(q.value||'').trim()?text+'\n'+q.value:text;
  bxTyped();
}
/** The window was just shown. */
function bxShow(light){
  document.body.classList.toggle('light',!!light);
  const q=bxEl('q');bxSel='';bxShown=bxMatch(bxList,q.value);bxTall=0;bxDraw();
  q.focus&&q.focus();q.setSelectionRange&&q.setSelectionRange(q.value.length,q.value.length);
}
function bxSetup(){
  const q=bxEl('q');if(!q)return;
  try{const d=localStorage.getItem(BX_DRAFT);if(d)q.value=d}catch(e){}
  q.addEventListener('input',bxTyped);
  q.addEventListener('keydown',bxKeydown);
  q.addEventListener('compositionstart',()=>{bxComposing=true});
  q.addEventListener('compositionend',()=>{bxComposing=false});
  // a click picks the row (Enter sends): the pointer resting on one does nothing
  bxEl('hits').addEventListener('mousedown',e=>{
    e.preventDefault();
    const row=e.target.closest&&e.target.closest('.hit');if(!row)return;
    bxSel=row.dataset.id;bxDraw();
  });
  bxDraw();
  bxPost({type:'ready',of:'box'});
}
