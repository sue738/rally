// 待ちにする with a time (lib/done.js wakeAt): the いつまで pulldown beside it. Without one, a parked card comes back to Your Turn
// when its session ends a turn you did not start (a notification, another session's message, a timed wake-up).
/** The times offered, as [value, label]: ms since the epoch from now. */
function parkWhenChoices(now=new Date()){
  const at=(d,h)=>{const x=new Date(now);x.setDate(x.getDate()+d);x.setHours(h,0,0,0);return x.getTime()};
  const out=[[now.getTime()+3600000,t('1時間後')]];
  if(now.getHours()<18)out.push([at(0,19),t('今夜 19:00')]);
  out.push([at(1,9),t('明日 9:00')],[at(3,9),t('3日後 9:00')],[at(7,9),t('1週間後 9:00')]);
  return out;
}
function parkWhenText(ms){const d=new Date(ms),p=n=>String(n).padStart(2,'0');return (d.getMonth()+1)+'/'+d.getDate()+' '+d.getHours()+':'+p(d.getMinutes())}
function parkWhenSelect(){
  return '<select id="parkwhen" class="mini tlb" aria-label="'+t('時刻を決めて待ちにする')+'" title="'+t('時刻を決めて待ちにします。その時刻か、それより前に新しい返答が来たら Your Turn へ戻ります')+'"><option value="">'+t('いつまで')+'</option>'
    +parkWhenChoices().map(x=>'<option value="'+x[0]+'">'+esc(x[1])+'</option>').join('')+'</select>';
}
