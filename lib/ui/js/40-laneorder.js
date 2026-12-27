// The lanes' order, top to bottom: drag a lane's header onto another lane to move it above or below (kept per viewer).
// The page's own order is what moveSel and 未読 walk, so the sections themselves are moved, not just painted elsewhere.
const LANE_ORDER=['needs-you','stale','working','done'];
/** What was stored, made a full order: unknown names and repeats dropped, a lane it does not name put at the end. */
function laneOrderFrom(stored){
  const kept=Array.isArray(stored)?stored.filter((c,i)=>LANE_ORDER.includes(c)&&stored.indexOf(c)===i):[];
  return [...kept,...LANE_ORDER.filter(c=>!kept.includes(c))];
}
function laneOrderMove(order,col,target,after){
  if(col===target||!order.includes(col)||!order.includes(target))return order;
  const rest=order.filter(c=>c!==col);
  rest.splice(rest.indexOf(target)+(after?1:0),0,col);
  return rest;
}
function laneOrderSetup(){
  const secs=[...document.querySelectorAll('section.col[data-col]')];
  if(!secs.length)return;
  const of=col=>secs.find(s=>s.dataset.col===col);
  let order=(()=>{try{return laneOrderFrom(JSON.parse(localStorage.getItem('laneorder')||'null'))}catch(e){return laneOrderFrom(null)}})();
  const paint=()=>{for(const col of order){const s=of(col);if(s&&s.parentElement)s.parentElement.appendChild(s)}};
  const unmark=()=>{for(const s of secs)s.classList.remove('lanebefore','laneafter')};
  const isLane=e=>[...e.dataTransfer.types].includes('text/x-aklane');
  const lower=(e,s)=>{const r=s.getBoundingClientRect();return e.clientY>r.top+r.height/2};
  paint();
  for(const s of secs){
    const h=s.querySelector('h2');if(!h)continue;
    h.draggable=true;
    h.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/x-aklane',s.dataset.col);e.dataTransfer.effectAllowed='move'});
    h.addEventListener('dragend',unmark);
    s.addEventListener('dragover',e=>{if(!isLane(e))return;e.preventDefault();e.dataTransfer.dropEffect='move';unmark();s.classList.add(lower(e,s)?'laneafter':'lanebefore')});
    s.addEventListener('dragleave',e=>{if(!s.contains(e.relatedTarget))s.classList.remove('lanebefore','laneafter')});
    s.addEventListener('drop',e=>{const col=e.dataTransfer.getData('text/x-aklane');unmark();if(!col)return;e.preventDefault();
      order=laneOrderMove(order,col,s.dataset.col,lower(e,s));paint();
      try{localStorage.setItem('laneorder',JSON.stringify(order))}catch(x){}});
  }
}
laneOrderSetup();
