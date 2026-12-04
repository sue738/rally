// ⚙ → 長い会話の注意: the conversation size from which the session panel shows its one-line hint above the message box
// (04-panel-html.js ctxHintHtml), and its other line on coming back after an hour. Kept in this Mac's page storage; 出さない turns both off.
function ctxPopOpen(on){
  const pop=$('#ctxpop');if(!pop)return;
  // like the ⚙ menu, it lives on the page itself: the header clips what overflows it
  if(!pop.dataset.wired){pop.dataset.wired='1';if(pop.parentElement!==document.body)document.body.appendChild(pop);
    pop.addEventListener('mousedown',e=>e.stopPropagation());
    document.addEventListener('mousedown',()=>{if(!pop.hidden)pop.hidden=true});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){pop.hidden=true;e.stopPropagation()}},true)}
  if(on==null)on=pop.hidden;
  if(!on){pop.hidden=true;return}
  const cur=ctxHintAt();
  const list=[...new Set([...CTX_HINT_CHOICES,cur])].sort((a,b)=>a-b);
  pop.innerHTML='<div class="csh">'+t('会話がこの大きさを超えたら、送信欄の上に新しいセッションをすすめる一行を出す')+'</div>'
    +'<div class="chips lrow">'+list.map(n=>'<button type="button" data-n="'+n+'"'+(n===cur?' class="on" aria-pressed="true"':' aria-pressed="false"')+'>'+esc(n?tok(n):t('出さない'))+'</button>').join('')+'</div>'
    +'<div class="csn dim">'+t('送信は止めません。費用はキャッシュ読み込みの単価、1時間以上あいたあとは1時間キャッシュ書き込みの単価で数えます')+'</div>';
  for(const b of pop.querySelectorAll('button[data-n]'))b.onclick=e=>{e.stopPropagation();const n=+b.dataset.n;if(n===ctxHintAt())return;
    ctxHintSet(n);flash(t('長い会話の注意: {s}',{s:ctxHintLabel(n)}));ctxPopOpen(true);
    if(openCard&&panelOpen()&&panelKey===openCard.agent+':'+openCard.id)openDetail(openCard,true)};
  const sb=$('#setbtn'),r=sb?sb.getBoundingClientRect():{bottom:40,right:window.innerWidth-16};
  pop.style.top=Math.round(r.bottom+4)+'px';pop.style.right=Math.max(8,Math.round(window.innerWidth-r.right))+'px';
  pop.hidden=false;
}
