// ⚙ → 新規起動を待たせる (lib/resourceguard.js, lib/keepawake.js): off by default. When on, a new
// (not a reply/resume) session's start is held back a little while the Mac is hot, its CPUs are
// busy, or memory is tight; a separate switch keeps the Mac awake while anything is working.
const SENS=[['soft','敏感(少し厳しいだけで緩める)'],['normal','標準'],['hard','鈍感(かなり厳しい時だけ)']];
function resourcesNow(){const r=live&&live.resources;return{enabled:!!(r&&r.enabled),sensitivity:(r&&r.sensitivity)||'normal',keepAwake:!!(r&&r.keepAwake)}}
function resourceSummary(){const{enabled,keepAwake}=resourcesNow();return enabled?(keepAwake?t('オン・スリープさせない'):t('オン')):t('オフ')}
function resourcePopOpen(on){
  const pop=$('#respop');if(!pop)return;
  if(!pop.dataset.wired){pop.dataset.wired='1';if(pop.parentElement!==document.body)document.body.appendChild(pop);
    pop.addEventListener('mousedown',e=>e.stopPropagation());
    document.addEventListener('mousedown',()=>{if(!pop.hidden)pop.hidden=true});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){pop.hidden=true;e.stopPropagation()}},true)}
  if(on==null)on=pop.hidden;
  if(!on){pop.hidden=true;return}
  const{enabled,sensitivity,keepAwake}=resourcesNow();
  const mode=(value,label)=>'<button type="button" data-en="'+value+'" class="'+(enabled===value?'on':'')+'" aria-pressed="'+(enabled===value)+'">'+t(label)+'</button>';
  const sensRow=SENS.map(([k,label])=>'<button type="button" data-k="'+k+'"'+(k===sensitivity?' class="on" aria-pressed="true"':' aria-pressed="false"')+'>'+t(label)+'</button>').join('');
  pop.innerHTML='<div class="chips lrow">'+mode(false,'オフ')+mode(true,'新規起動を待たせる')+'</div>'
    +(enabled?'<div class="csh">'+t('どんな条件で緩めるか')+'</div><div class="chips lrow">'+sensRow+'</div>':'')
    +'<label class="smsw" role="menuitemcheckbox" aria-checked="'+keepAwake+'"><input type="checkbox" id="respkeepawake"'+(keepAwake?' checked':'')+'> '+t('スリープさせない(何か動いている間)')+'</label>'
    +'<div class="csn dim">'+t('新しい会話の起動だけに効きます。返信中の会話は待たせません')+'</div>';
  for(const b of pop.querySelectorAll('button[data-en]'))b.onclick=e=>{e.stopPropagation();const next=b.dataset.en==='true';if(next===enabled)return;
    post({type:'resourceguard',enabled:next,sensitivity,keepAwake});if(native){live.resources={enabled:next,sensitivity,keepAwake};resourcePopOpen(true)}};
  for(const b of pop.querySelectorAll('button[data-k]'))b.onclick=e=>{e.stopPropagation();const k=b.dataset.k;if(k===sensitivity)return;
    post({type:'resourceguard',enabled,sensitivity:k,keepAwake});if(native){live.resources={enabled,sensitivity:k,keepAwake};resourcePopOpen(true)}};
  const ck=pop.querySelector('#respkeepawake');if(ck)ck.onchange=()=>{const next=ck.checked;
    post({type:'resourceguard',enabled,sensitivity,keepAwake:next});if(native){live.resources={enabled,sensitivity,keepAwake:next};resourcePopOpen(true)}};
  const sb=$('#setbtn'),r=sb?sb.getBoundingClientRect():{bottom:40,right:window.innerWidth-16};
  pop.style.top=Math.round(r.bottom+4)+'px';pop.style.right=Math.max(8,Math.round(window.innerWidth-r.right))+'px';
  pop.hidden=false;
}
// the app's answer: saved, so the setting takes effect on the next reload
window.__kanban.resourceGuard=function(r){
  if(r&&r.ok){flash(t('新規起動を待たせる設定を変えました: {s}',{s:resourceSummary()}));load()}
  else{flash(t('変えられませんでした: {e}',{e:(r&&r.error)||'?'}));load()}
};
