// The session panel's markup (openDetail in 03-panel.js assembles and wires it). HTML only.
// what a redraw (openDetail keep) puts back as it was
function detailPrev(h0){
  return {
    text:($('#mbody .msg textarea')||{}).value||'',
// the panel's terminal had the keys: they go back to it, not to the (hidden) message box
    focus:(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#mterm'))?'__term':(document.activeElement||{}).id||((document.activeElement||{}).tagName==='TEXTAREA'?'__msg':''),
    caret:(document.activeElement||{}).selectionStart,
    hist:h0?h0.innerHTML:'',
    vsig:h0?h0.dataset.vsig:undefined,          // what that html was drawn from: without it the thread is never compared with the state again (histReconcile)
    scroll:h0?h0.scrollTop:0,
    toast:($('#mbody .toast')||{}).textContent||'',
    attsNode:$('#mbody .atts'),
  };
}
function detailMetaHtml(c,sendable,rc,parent){
  const rJa=reasonJa(c);
// Only what the conversation below does not already say, in two dim lines; the rest is a hover away.
  const plain=h=>String(h||'').replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  const facts=[(COL_JA[c.column]||c.column)+(rJa?' · '+plain(rJa):''),
    c.project||'',
    (c.firstT?t('{ago}前から',{ago:ago(Math.round((Date.now()-c.firstT)/1000))}):''),
    t('ツール{n}回',{n:c.toolCalls||0}),
    c.model||'',
// 入力 includes the cached context read again each turn: a size, not a bill
    c.usage&&c.usage.inTok?(t('入力 {i} / 出力 {o}',{i:tok(c.usage.inTok),o:tok(c.usage.outTok||0)})+(c.usage.turns?' · '+t('{n}往復',{n:c.usage.turns}):'')+(c.usage.usd!=null?' · '+t('API 換算 {usd}',{usd:usdText(c.usage)}):'')):'',
    c.aliveName?(t('起動中: ')+c.aliveName):'',
    c.id].filter(Boolean);
  c.factLine=facts.join(' · ');
  const ctx=c.usage&&c.usage.ctx||0;
// same thresholds as the status bar
  const ctxCls=ctx>=900000?'bad':ctx>=400000?'warn':'';
  const ctxWin=ctxWindow(c,ctx),ctxPct=ctxWin?Math.min(100,Math.round(ctx/ctxWin*100)):0;
  let meta='<div class="mstat" title="'+esc(c.factLine)+'">'
    +'<span class="lane c-'+esc(c.column)+'" title="'+t('レーン(カードのいる列)')+'">'+esc(COL_JA[c.column]||c.column)+'</span>'
    +(rJa?'<span class="mi why" title="'+t('状態 — このレーンにいる理由')+'"><span class="sdot c-'+esc(c.column)+'" aria-hidden="true"></span>'+rJa+'</span>':'')
    +'<span class="mi dim mproj" title="'+t('プロジェクト(作業フォルダ): ')+esc(c.project||t('不明'))+'">'+MSTAT_ICON.folder+'<span>'+esc(short(c.project||'')||t('(不明)'))+'</span></span>'
    +'<span class="mi dim mago" title="'+t('最後に動いたのは {ago}前',{ago:esc(ago(c.idleS))})+(c.lastT?'('+esc(new Date(c.lastT).toLocaleString(LANG==='en'?'en-US':'ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}))+')':'')+'">'+MSTAT_ICON.clock+'<span>'+esc(t('{ago}前',{ago:ago(c.idleS)}))+'</span></span>'
    +bgNote(c)
    +etaChip(c).replace('class="eta','class="mi eta')
    +(ctx?'<span class="mi ctx '+ctxCls+'" title="'+t('文脈 — いまの会話の大きさ(直近のリクエスト) {n} トークン',{n:tok(ctx)})
      +(ctxWin?t('。{win} の窓の {pct}%',{win:ctxWin===1000000?'1M':tok(ctxWin),pct:ctxPct}):t('。モデルの窓の大きさは記録にないので割合は出しません'))+'">'+MSTAT_ICON.ctx+'<span>'+tok(ctx)+'</span>'
      +(ctxWin?'<span class="cbar" aria-hidden="true"><i style="width:'+ctxPct+'%"></i></span>':'')+'</span>':'')
    +(c.usage&&c.usage.inTok?'<span class="mi dim mtotal" title="'+esc(totalTitle(c.usage))+'">'+MSTAT_ICON.total+'<span>'+tok((c.usage.inTok||0)+(c.usage.outTok||0))+'</span></span>':'')
    +(c.usage&&c.usage.usd!=null&&(c.usage.usd>0||c.usage.unpriced)?'<span class="mi dim musd" title="'+esc(usdTitle(c.usage))+'">'+MSTAT_ICON.usd+'<span>'+esc(usdText(c.usage))+'</span></span>':'')
// the branch and its pull request (filled by askPr): shown with the status, not on a line of its own
    +(convAgent(c)&&c.project?'<span id="mpr" class="prbox"'+(prCache.get(c.agent+':'+c.id)?'':' hidden')+'>'+prHtml(prCache.get(c.agent+':'+c.id),c.agent+':'+c.id)+'</span>':'')
    +'</div>'
    +(c.forkOf||(c.forks||[]).length?'<div class="forks">'
      +(c.forkOf?'<span class="dim">'+t('複製元')+'</span> '+forkLink(c.forkOf,'forkof'):'')
      +((c.forks||[]).length?'<span class="dim">'+t('複製したもの')+'</span> '+c.forks.slice(0,6).map(id=>forkLink(id,'forkkid')).join(''):'')+'</div>':'')
// what the session does, below what it is: /compact, 端末へ, the terminal
    +'<div class="mbtns">'
      +(ctxCls&&c.agent==='claude'?'<button class="mini compact" title="'+t('送信欄に /compact を入れます')+'">/compact</button>':'')
      +(canGoTerm(c)?'<button class="mini goterm" title="'+t('このセッションが開いている端末へ ({key})',{key:esc(kmL('panel.goterm'))})+'">'+t('端末へ')+' ↗</button>':'')
      +(canPty(c)?'<button class="mini ptygo" title="'+(c.alive?t('下のターミナルでこのセッションを開きます。タブを閉じてもセッションは動き続けます'):t('下のターミナルでこのセッションを再開します(claude --resume)'))+'">'+(c.alive?t('ここで開く'):t('ここで再開'))+'</button>':'')
    +'</div>';
  const kids=(live.cards||[]).filter(x=>x.parentId===c.id&&x.agent===c.agent).sort((x,y)=>y.lastT-x.lastT);
  meta='<div class="ttlrow"><button class="mini mfoldbtn" id="mfold" title="'+t('上の情報を畳む / 広げる ([)')+'" aria-expanded="'+(panelFold?'false':'true')+'">'+(panelFold?'▸':'▾')+'</button><div id="clabel" class="ttl" title="'+t('クリックで書き換え(空にすると自動の題名に戻ります)')+'">'+ico(c)+esc(c.title||t('(題名なし)'))+(c.titleMine?'<span class="mine" title="'+t('あなたがつけた題名')+'">✎</span>':'')+'</div>'
// 待ち / 完了 live on the title row, the one part every panel view keeps; they wrap under the title when narrow
    +'<div class="tctl">'+(sendable&&!c.subagent?(c.done
      ?'<span class="tlane dim">'+t('完了 {ago}前',{ago:esc(ago(Math.round((Date.now()-c.done.at)/1000)))})+'</span><button id="undone" class="mini tlb" title="'+t('完了を取り消します')+'">'+t('取り消す')+'</button>'
      :(c.parked?'<span class="tlane dim" title="'+(c.parked.wakeAt?esc(t('{at} に Your Turn へ戻ります(それより前に返答が来ても戻ります)',{at:parkWhenText(c.parked.wakeAt)})):t('新しい返答が来たら Your Turn へ戻ります'))+'">'+t('待ち中')+(c.parked.wakeAt?' · '+esc(parkWhenText(c.parked.wakeAt)):'')+'</span><button id="unpark" class="mini tlb" title="'+t('待ちから外し、本来のレーンに戻します')+'">'+t('待ちを外す')+'</button>'
        :'<button id="dopark" class="mini tlb" title="'+t('いったん脇に置いて Waiting に移します。新しい返答が来るか、このセッションへ指示すると戻ります。セッションには何も送りません')+'">'+t('待ちにする')+'</button>'+parkWhenSelect())
       +'<button id="dodone" class="mini tlb primary" title="'+t('このカードを完了に移します。セッションには何も送りません')+'">'+t('完了にする')+'</button>'):'')+'</div>'
    +'<button class="mini copybtn" id="mcopy" title="'+t('セッションIDをコピー ({key})',{key:esc(kmL('panel.copyid'))})+'" aria-label="'+t('セッションIDをコピー')+'"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button><button class="mini mx" id="mclose2" title="'+t('閉じる (Esc)')+'">×</button></div>'
    +(parent?'<button class="mini back" id="mparent">'+t('← 親: ')+esc(parent.title||short(parent.project)||parent.id.slice(0,8))+'</button>':'')
    +meta
    +(kids.length?(()=>{
      const run=kids.filter(kidAtWork),fin=kids.filter(k=>!kidAtWork(k));
// a finished one's last word is its result
      const res=k=>{const t=!kidAtWork(k)&&k.last&&k.last.assistant||'';return t?'<span class="kres">'+esc(t.replace(/\s+/g,' ').slice(0,280))+'</span>':''};
      const row=k=>'<button class="kid'+(kidAtWork(k)?' run':'')+'" data-id="'+esc(k.id)+'">'
        +'<span class="dot"></span><span class="kt">'+esc(k.title||k.agentType||k.id.slice(0,14))+res(k)+'</span>'
        +'<span class="dim">'+esc(t('{ago}前',{ago:ago(k.idleS)}))+'</span></button>';
// folded by default so a long list does not push the conversation off the panel
      return '<details class="kids"'+(kidsOpen.has(c.agent+':'+c.id)?' open':'')+'><summary class="kh"><b>'+t('サブエージェント')+'</b><span class="dim">'+(run.length?t('実行中 {n} / ',{n:run.length}):'')+t('{n}件',{n:kids.length})+'</span></summary>'
        +run.map(row).join('')
        +(fin.length?'<div class="kfin"><div class="kfh dim">'+t('結果 {n}件',{n:fin.length})+'</div>'+fin.slice(0,30).map(row).join('')+'</div>':'')
        +'</details>'})():'');
  return meta;
}
/** A codex or antigravity session's --model menu: 既定, the models its CLI offers (live.models: codex's own list), then up to 4 others its sessions ran recently. */
function agentModels(c){
  const offered=((live.models||{})[c.agent]||[]).map(m=>[m.v,m.l,m.d+(typeof rateText==='function'&&rateText(m.v)?' · '+rateText(m.v)+t('(100万トークン 入力/出力)'):'')]);
  const seen=[];for(const x of [...(live.cards||[])].filter(x=>x.agent===c.agent&&x.model).sort((a,b)=>(b.lastT||0)-(a.lastT||0)))
    if(x.model!==c.model&&!seen.includes(x.model)&&!offered.some(o=>o[0]===x.model)&&seen.length<4)seen.push(x.model);
  return [['',t('既定')],...offered,...seen.map(m=>[m,m])];
}
function modelPickOf(c){
  const cur=c.model?modelLabel(c.model,c.modelId):'';
  const fv=famVersions();
  const mLabel=(v)=>!v?t('既定')+(cur?' '+cur:''):v+(fv[v]?' '+fv[v]:'');
  return {cur,fv,mLabel};
}
// /effort's levels, and the one picked per session (until reload: the CLI does not record it where the board reads)
// when to pick which (Anthropic's guidance for the current models): shown on each choice, and as 新規's presets
const EFFORT_LEVELS=[['low','雑談・単純作業・調べ物の下請け'],['medium','普段のコーディング(Opus 5.5 の初期値)'],['high','頭を使う設計・調査'],['xhigh','大きな実装・長く任せる作業'],['max','正しさ最優先(コストは最大)']];
// {p}: the model's API price per million tokens, input/output (ratePair)
const MODEL_GUIDE={opus:'普段使いのおすすめ({p})',sonnet:'量の多い作業を安く({p})',haiku:'単純で速く・最安',fable:'難問・厳しいレビューだけ(最も高い {p})'};
// 新規's presets: a situation → model + 考える深さ
// [name, model, effort, when, 精度, 費用, key] — key: the one the header's 難問 / ライト opens 新規 with; six picked to span the range (any other pair: the model and 深さ menus);
// 精度 and 費用 out of 5 (½ steps), relative to each other: a rough guide
const RECIPES=[['難問・レビュー','fable','high','ほかで解けない問題・厳しいレビュー',5,5,'hard'],['大きな実装','opus','xhigh','設計からの実装・長く任せる作業',4.5,4],
  ['普段','opus','medium','普段のコーディング・調べもの',4,3],
  ['量をこなす','sonnet','medium','似た作業の繰り返し・費用を抑えたい調査',3,1.5],['ライトな相談','sonnet','low','短い質問・壁打ち・方針の確認',2.5,1.5,'light'],
  ['大量に安く','haiku','high','数が多い作業・1件ごとに少し判断が要る分類やチェック・大量の下請け',2,0.5]];   // 精度の高い順
// API rates per million tokens (input, output), as shown on each おすすめ. The state carries the list in use
// (live.rates: lib/rates.json, or a later one the app fetched — lib/price.js); these two are that file as it
// was built, standing in until the first state arrives (a test holds them to it)
const MODEL_RATES={opus:[4,20],sonnet:[2,10],haiku:[0.1,0.5],fable:[8,40]};
const CODEX_RATES={'gpt-6-astra':[10,50],'gpt-6.1-sol':[2,10],'gpt-6-sol':[2,10],'gpt-6-luna':[0.1,0.5],'gpt-5.6-sol':[4,20],'gpt-5.6-terra':[2,12],'gpt-5.6-luna':[0.2,1.2]};
const ratesNow=()=>{const r=live.rates;return r&&r.claude&&r.codex?r:{claude:MODEL_RATES,codex:CODEX_RATES}};
const rateRow=(o,m)=>Object.prototype.hasOwnProperty.call(o,m)&&Array.isArray(o[m])&&o[m].length>=2&&o[m].slice(0,2).every(v=>typeof v==='number'&&isFinite(v))?o[m]:null;
const rateOf=m=>{const r=ratesNow();return rateRow(r.claude,m)||rateRow(r.codex,m)};
function rateText(m){const r=rateOf(m);return r?'$'+r[0]+' / $'+r[1]:''}
/** '$4/$20', as the model menu's guide carries it; '' for a model with no listed price */
function ratePair(m){const r=rateOf(m);return r?'$'+r[0]+'/$'+r[1]:''}
/** a model menu guide with its price in place; one with no listed price loses the empty brackets */
function modelGuide(m){const p=ratePair(m),s=t(MODEL_GUIDE[m],{p});return p?s:s.replace(/\s*\(\s*\)|,?\s+(?=\))/g,'')}
// the 費用 bar's full length: the dearest output price among the listed models, claude's and codex's
function rateMax(){const r=ratesNow();return Math.max(0,...[...Object.keys(r.claude),...Object.keys(r.codex)].map(m=>(rateOf(m)||[0,0])[1]))||1}
// codex: its reasoning levels (~/.codex/models_cache.json lists them per model; ultra is not on every one)
const CODEX_EFFORTS=[['low','速い・軽い'],['medium','普段の作業(多くのモデルの初期値)'],['high','頭を使う設計・調査'],['xhigh','大きな実装・長く任せる作業'],['max','最大'],['ultra','最上(対応モデルのみ)']];
function effortLevelsFor(agent){return (agent==='codex'?CODEX_EFFORTS:agent==='claude'?EFFORT_LEVELS:[]).map(([v,d])=>[v,t(d)])}
/** codex's models by role, from its own list: the frontier one (astra), the workhorse (sol), the fast one (luna) */
function codexRoles(){const ms=((live.models||{}).codex||[]).map(m=>m.v),f=re=>ms.find(v=>re.test(v));return {top:f(/astra/i),work:f(/sol/i),fast:f(/luna/i)}}
/** おすすめ for an agent: {n, m, e, w, q (精度 /5), cost (0–1 of the dearest), tip} — claude's from RECIPES and the API
 *  rates; codex's by its models' roles, 費用 relative only (OpenAI's rates are not checked here) */
function recipesFor(agent){
  const priced=(x)=>{const r=rateOf(x.m);return {...x,cost:r?r[1]/rateMax():x.cost,tip:r?t('API 単価 {rate}(100万トークンあたり 入力 / 出力)。バーは最も高いモデルの出力単価 ${max} を最大にした比率',{rate:rateText(x.m),max:rateMax()}):x.tip}};
  if(agent==='claude')return RECIPES.map(([n,m,e,w,q,,k])=>priced({n:t(n),m,e,w:t(w),q,cost:null,tip:'',k:k||''}));
  if(agent==='codex'){const r=codexRoles(),out=[],tip=t('相対的な目安(このモデルの単価は未確認)');
    if(r.top)out.push({n:t('難問・レビュー'),m:r.top,e:'high',w:t('ほかで解けない問題・厳しいレビュー'),q:5,cost:1,tip,k:'hard'});
    if(r.work){out.push({n:t('大きな実装'),m:r.work,e:'xhigh',w:t('設計からの実装・長く任せる作業'),q:4.5,cost:0.6,tip});
      out.push({n:t('普段'),m:r.work,e:'medium',w:t('普段のコーディング・調べもの'),q:4,cost:0.4,tip});
      out.push({n:t('ライトな相談'),m:r.work,e:'low',w:t('短い質問・壁打ち・方針の確認'),q:3.5,cost:0.3,tip,k:'light'})}
    if(r.fast)out.push({n:t('大量に安く'),m:r.fast,e:'high',w:t('数が多い作業・簡単な作業'),q:2.5,cost:0.15,tip});
    return out.map(priced)}
  return [];
}
/** 精度 and 費用 as two short bars */
function recipeBars(x){
  const qw=Math.round(x.q/5*100),cw=x.cost==null?0:Math.max(2,Math.round(x.cost*100));
  return '<span class="rbars"><span class="rbar" title="'+t('精度の目安(5段階で {q})',{q:x.q})+'"><span class="rbl">'+t('精度')+'</span><span class="rtrack"><span class="rfill rfq" style="width:'+qw+'%"></span></span></span>'
    +'<span class="rbar" title="'+esc(x.tip||'')+'"><span class="rbl">'+t('費用')+'</span><span class="rtrack"><span class="rfill rfc" style="width:'+cw+'%"></span></span>'+(rateText(x.m)?'<span class="rnum">'+esc(rateText(x.m))+'</span>':'')+'</span></span>';
}
const effortPicked=new Map();
// 長い会話の注意: past the size picked in ⚙ (200k unless changed, 0 = off), one line above the message box says what
// the length alone costs per exchange, and offers a new session in the same folder. Nothing is held back: the message
// box works as before.
const CTX_HINT_CHOICES=[0,100000,200000,300000,400000],CTX_HINT_DEFAULT=200000;
function ctxHintAt(){try{const v=localStorage.getItem('ctxhint');if(v!=null&&v!==''&&isFinite(+v)&&+v>=0)return +v}catch(e){}return CTX_HINT_DEFAULT}
function ctxHintSet(n){try{localStorage.setItem('ctxhint',String(n))}catch(e){}}
function ctxHintLabel(n){return n?t('{n} から',{n:tok(n)}):t('出さない')}
// × on the line: not again for that session until Rally is opened again
const ctxHintHidden=new Set();
// Which line it is: '' none · 'size' the long conversation · 'cold' back after the hour its cache is kept (lib/lastMessage.js
// withRead: usage.cold), when the next send writes the whole conversation again whichever model takes it — the one moment
// a lighter model costs nothing extra to move to.
function ctxHintKind(c,key){
  const ctx=c&&c.usage&&c.usage.ctx||0,at=ctxHintAt();
  if(!at||ctx<at||c.agent!=='claude'||c.subagent||ctxHintHidden.has(key))return '';
  const k=c.usage.cold,idle=c.lastT?Date.now()-c.lastT:(c.idleS||0)*1000;
  return k&&k.min>0&&typeof k.usd==='number'&&isFinite(k.usd)&&idle>=k.min*60000&&c.column!=='working'?'cold':'size';
}
function ctxHintHtml(c,key){
  const kind=ctxHintKind(c,key);if(!kind)return '';
  const ctx=c.usage.ctx,money=usd=>'$'+(usd<0.1?usd.toFixed(3):usd.toFixed(2));
  let msg,tip='',light='';
  if(kind==='cold'){
    const k=c.usage.cold,l=typeof k.lighterUsd==='number'&&isFinite(k.lighterUsd)?k.lighter:'';
    msg=t('1時間あいたので Claude のキャッシュが消えて、コンテキスト({n})の読み直しで 約 {usd} かかります。新しいセッションならかかりません',{n:tok(ctx),usd:money(k.usd)});
    tip=t('キャッシュは最後のやり取りから1時間で消えます。次の送信の最初の1回だけ、会話全体を1時間キャッシュ書き込みの単価で読み直します');
    const on=l&&modelPicked.get(key)===l;
    if(l)light='<button class="mini ctxlight'+(on?' on':'')+'" data-m="'+esc(l)+'"'+(on?' disabled':'')+' title="'+esc(t('次の送信から {l} を使います(送信欄のモデルの選択と同じ)。どちらのモデルでも読み直すので、切り替えで増える費用はありません',{l}))+'">'+esc(on?t('{l} にしました',{l}):t('{l} なら 約 {usd}',{l,usd:money(k.lighterUsd)}))+'</button>';
  }else{
    // what the length alone costs per exchange, from this session's own last exchanges (lib/lastMessage.js withRead)
    const usd=typeof c.usage.exUsd==='number'&&isFinite(c.usage.exUsd)?c.usage.exUsd:null;
    msg=usd==null?t('コンテキストが {n} あります。compact か新しいセッションで節約できます',{n:tok(ctx)})
      :t('コンテキスト({n})の分だけで1往復 約 {usd} かかっています。compact か新しいセッションで節約できます',{n:tok(ctx),usd:money(usd)});
    if(usd!=null)tip=t('直近 {k} 往復の平均。1往復の中でツールを使うたびに会話全体を読み直す分を、キャッシュ読み込みの単価で数えています',{k:c.usage.exN||1});
  }
  return '<div class="ctxhint" data-k="'+kind+'" role="note"><span class="ctxmsg"'+(tip?' title="'+esc(tip)+'"':'')+'>'+esc(msg)+'</span>'+light
    +(c.project?'<button class="mini ctxnew" title="'+esc(t('同じフォルダで新しいセッションを開きます。このセッションはそのまま残ります'))+'">'+t('新しいセッション')+'</button>':'')
    +'<button class="mini ctxhide" title="'+esc(t('このセッションでは出さない(Rally を開き直すまで)。出す大きさは ⚙ → 長い会話の注意 で変えられます'))+'" aria-label="'+esc(t('この注意を閉じる'))+'">×</button></div>';
}
function detailSendBox(c,key){
// A headless resume starts a second process replaying the transcript, so a live session's
// message is queued instead. (Not named `live`: that is the board's global state.)
  const isLive=!!c.alive;
// an idle background session is between turns: the board stops and continues it, so the message lands now
  const wakeable=isLive&&c.aliveKind==='background'&&c.aliveStatus==='idle';
  const holds=isLive&&!wakeable;
// non-claude agents are offered the models their own sessions ran, not Claude's
  const MODELS=c.agent!=='claude'?agentModels(c):[['',t('既定')],...['opus','sonnet','haiku','fable'].map(m=>[m,m+(famVersions()[m]?' '+famVersions()[m]:''),modelGuide(m)])];
  const {cur,fv,mLabel}=modelPickOf(c);
  const modelPick=(sel)=>'<span class="mmodew mmodelw"><button class="mini tflag mmodel" data-model="'+esc(sel||'')+'" aria-haspopup="menu" title="'+t('この送信で使うモデル')+(cur?t('(既定 = このセッションがいま使っている {m})',{m:esc(c.modelId||c.model)}):'')+'">'+esc(mLabel(sel))+' ▾</button>'
    +'<div class="modemenu modelmenu" role="menu" hidden>'+MODELS.map(([v,l,d])=>'<button role="menuitem" data-m="'+esc(v)+'" class="'+((sel||'')===v?'on':'')+'"><b>'+esc(l)+'</b><span class="dim">'
      +(d?esc(d)+(v&&v===c.model?t('(いま使っている)'):''):!v?(cur?t('このセッションがいま使っている {m}。変えなければこのまま続きます',{m:esc(cur)}):t('このセッションの設定のまま')):fv[v]?esc(v)+' '+esc(fv[v])+(aliasIds()[v]?t('(いまの claude がこの名前で選ぶ版)'):t('(この Mac の最近のセッションで使われた版)')):c.agent!=='claude'?esc(v)+t('(この Mac の最近の {agent} セッションで使われたモデル)',{agent:esc(c.agent)}):esc(v))+'</span></button>').join('')+'</div></span>';
  const sendBox=ctxHintHtml(c,key)+'<div class="row msg tbox">'
    +'<div class="prompt"><span class="ps">❯</span><textarea maxlength="4000" spellcheck="false" placeholder="'+(holds?(c.agent==='claude'&&c.aliveName?t('動いているこのセッションへ'):t('空き次第このセッションへ')):t('このセッションへ'))+'"></textarea></div>'
    +'<div class="atts"></div>'
    +'<div class="foot">'
    // おすすめ: a situation picks the model and 考える深さ together (claude), left of both
    +((c.agent==='claude'||c.agent==='codex')&&!c.subagent&&recipesFor(c.agent).length?'<span class="mmodew mrecw"><button id="mrecipe" class="mini tflag mrecipe" aria-haspopup="menu" title="'+t('場面からモデルと考える深さを一緒に選ぶ')+'">'+t('おすすめ')+' ▾</button><div class="modemenu recipemenu" role="menu" hidden>'
      +recipesFor(c.agent).map(x=>'<button role="menuitem" data-m="'+esc(x.m)+'" data-e="'+x.e+'"><b>'+esc(x.n)+' <span class="dim">'+esc(x.m+'・'+x.e)+'</span></b>'+recipeBars(x)+'<span class="dim">'+esc(x.w)+'</span></button>').join('')+'</div></span>':'')
    +modelPick(modelPicked.get(key)||'')
    // 考える深さ: /effort for this session, sent when picked (claude only)
    +((c.agent==='claude'||c.agent==='codex')&&!c.subagent?'<span class="mmodew meffw"><button id="meffort" class="mini tflag meffort" aria-haspopup="menu" title="'+(c.agent==='claude'?t('このセッションの考える深さ(/effort)。選ぶとすぐ切り替えます'):t('codex の考える深さ(reasoning effort)。次の送信から使います'))+(effortPicked.get(key)?'':t('。いまは未指定: ')+((effortDefault(c.agent,c.modelId||c.model))?t('{agent} の設定の {v}',{agent:c.agent,v:effortDefault(c.agent,c.modelId||c.model)})+(c.agent==='claude'?t('(ターミナルで /effort を変えていればそちら)'):''):t('CLI の設定のまま(モデルの初期値)')))+'">'+esc(effortPicked.get(key)?t('深さ')+' '+effortPicked.get(key):t('深さ 既定')+((effortDefault(c.agent,c.modelId||c.model))?' '+effortDefault(c.agent,c.modelId||c.model):''))+' ▾</button><div class="modemenu effortmenu" role="menu" hidden>'
      +effortLevelsFor(c.agent).map(([v,d])=>'<button role="menuitem" data-e="'+v+'" class="'+(effortPicked.get(key)===v?'on':'')+'"><b>'+v+(!effortPicked.get(key)&&effortDefault(c.agent,c.modelId||c.model)===v?' <span class="dim">'+t('(既定)')+'</span>':'')+'</b><span class="dim">'+esc(d)+'</span></button>').join('')+'</div></span>':'')
    +(panelTermOK(c)?'<span class="mmodew"><button id="mmode" class="mini tflag mmode" data-m="'+esc(c.permMode||'default')+'" title="'+t('権限モード — いまのモード。選ぶとそのセッションのターミナルで切り替えます(Shift+Tab と同じ)')+'">'+esc(((PERM_MODES.find(x=>x[0]===(c.permMode||'default'))||[,c.permMode||t('確認あり')])[1]))+' ▾</button><div class="modemenu" hidden>'
      +PERM_MODES.map(([v,l,d])=>'<button data-m="'+v+'"><b>'+esc(l)+'</b><span class="dim">'+esc(d)+'</span></button>').join('')+'</div></span>':'')
    +'<button class="mini attbtn tflag" title="'+t('ファイルを添付(貼り付け・ドロップでも)')+'">+file</button>'
    +cameraBtn('mini tflag','+camera')
// 複製 (--fork): the message starts a new session carrying this conversation, instead of going here
    +(c.agent==='claude'&&!c.subagent?'<button class="mini forkbtn toggle tflag" title="'+t('この会話を複製して、別のセッション(別のカード)として送ります。元のセッションはそのままです(claude --fork-session)')+'">'+t('複製')+'</button><button class="mini forkwt toggle tflag" hidden title="'+t('複製した側を git worktree で始めます。元と並べて書き込んでもぶつかりません')+'">--worktree</button>':'')
    +(!c.subagent?wfChip(c):'')
// あとで送る: the next send goes at a picked time (23-later.js)
    +laterChip(c)
    +'</div></div>'
    +'<input type="file" class="attinput" multiple hidden><div class="toast"></div>';
  return sendBox;
}
function detailPendBox(c){
// Read by a model call over the conversation's tail (lib/pending.js), only on 棚卸し, so an unread
// session says so instead of claiming nothing is left.
  const p=c.wip;
  const pWhen=p&&p.at?t('{ago}前',{ago:ago(Math.round((Date.now()-p.at)/1000))}):'';
  let pInner;
  if(!p)pInner='';
  else if(p.status==='running')pInner='<div class="dim">'+t('確認中…(数十秒)')+'</div>';
  else if(p.status==='error')pInner='<div class="dim">'+esc(p.error||t('調べられませんでした'))+'</div>';
  else if(!(p.remaining||[]).length)pInner='<div class="dim">'+t('{when}の確認では、残っていることは見つかりませんでした',{when:esc(pWhen)})+'</div>';
  else pInner='<ul>'+p.remaining.map(r=>'<li>'+esc(r.what)+(r.evidence?'<div class="ev">'+esc(r.evidence)+'</div>':'')+'</li>').join('')
    +'</ul>'+((p.blocked||[]).length?'<div class="ev">'+t('判断待ち: ')+esc(p.blocked.join(' / '))+'</div>':'');
  const pStale=p&&p.at&&c.lastT&&c.lastT>p.at+60000;
  const pCount=p&&p.status==='ok'?(p.remaining||[]).length:null;
  const pSum=!p?t('未確認'):p.status==='running'?t('確認中…'):p.status==='error'?t('失敗'):pCount?t('{n}件',{n:pCount}):t('残りなし');
  // open again after a redraw only if you had it open on this same session (it is a modal now, not a remembered fold)
  const pOpen=pendOpenKey===c.agent+':'+c.id;
  const pendBox='<details class="pendbox"'+(pOpen&&pInner?' open':'')+'><summary class="ph"><b>'+t('残作業')+'</b>'
    +'<span class="'+(pCount?'pn':'dim')+'">'+esc(pSum)+'</span>'
    +(p&&p.status==='ok'?'<span class="dim">'+esc(pWhen)+(pStale?t(' · その後に動いています'):'')+'</span>':'')
    +'<button id="pscan" class="mini tflag"'+(p&&p.status==='running'?' disabled':'')+'>'+(p?t('調べ直す'):t('やり残しを調べる'))+'</button></summary>'+pInner+'</details>';
  return pendBox;
}
function detailQueuedNote(c){
  const qText=c.held&&c.held.length?(c.queuedPlain||''):(c.queued||'');
// 今の作業後に送る messages are shown in the thread (heldHtml); this note covers the rest
  return (qText?'<div class="mnote queued">'+t('送信待ち: ')+esc(qText)
// the CLI refused and kept it itself
      +(c.queuedFails&&/保存され/.test(c.queuedError||'')?'<div class="qerr">'+t('{agent} 側で保留中(次にこのセッションが起動したときに届きます)',{agent:esc(c.agent)})+(native&&c.agent==='claude'?' <button id="qattach">'+t('端末で開いて届ける')+'</button>':'')+'</div>'
        :c.queuedFails?'<div class="qerr">'+qerrText(c)+(native&&c.agent==='claude'&&/not trusted|状態を確認できず/i.test(c.queuedError||'')?' <button id="qattach">'+t('端末で開いて届ける')+'</button>':'')+(c.queuedFails>=5?' <button id="qretry">'+t('もう一度送る')+'</button>':'')+'</div>':'')
      +(!c.queuedFails?'<div class="qwhy dim">'+(c.alive&&c.aliveKind==='interactive'?t('ターミナルで開いているセッションなので、閉じたら送ります')+(native?t('(今すぐなら「端末で開いて届ける」)'):'')
        :c.alive&&c.aliveStatus==='busy'&&c.background?t('ターンは終わっていますが、裏でタスクが動いているので預かっています。止まったら自動で送ります')
        :c.alive&&c.aliveStatus==='busy'?t('作業中なので預かっています。手が空いたら自動で送ります')
        :t('次の更新(30秒ごと)で送ります'))+'</div>':'')
      +(!c.queuedFails&&native&&c.agent==='claude'&&c.alive&&c.aliveKind==='interactive'?' <button id="qattach">'+t('端末で開いて届ける')+'</button>':'')
      +' <button id="qfwd" title="'+t('別のセッションへ渡す(このセッションには送りません)')+'">'+t('別のセッションへ')+'</button> <button id="qcancel">'+t('取り消す')+'</button></div>':'');
}
