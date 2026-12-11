function reportFitDay(report) {
  const month=periodMonth(report?.period);
  return month && validDate(report?.dataAsOf) && report.dataAsOf.startsWith(month+"-") ? report.dataAsOf : null;
}

function fitReportPair(month = s.activeMonth) {
  const current = month===s.activeMonth ? s.detail : s.monthArchives?.[month]?.detail;
  if (!current || periodMonth(current.period)!==month) return {current:null,previous:null};
  const candidate = month===s.activeMonth ? s.detailPrevious : null;
  const previous = candidate && periodMonth(candidate.period)===month ? candidate :
    (s.detailHistory||[]).findLast(r=>periodMonth(r.period)===month && (!r.dataHash || r.dataHash!==current.dataHash));
  return {current,previous:previous||null};
}

function reportFitId(row) {
  const name=row.name??row.a??"", address=row.address??row.b??"";
  const explicit=s.fitLinks?.[routeNorm(name,true)+"|"+routeNorm(address,true)] || row.kpiId || row.shopId || row.id;
  if(explicit) return normalizeId(explicit);
  const linked=linkedOutlet(row); if(linked?.kpiId || linked?.id)return normalizeId(linked.kpiId||linked.id);
  const clients=(s.clients||[]).filter(c=>c.a===name && c.b===address);
  return clients.length===1 ? normalizeId(clients[0].kpiId) : "";
}

function reportFitIndex(report) {
  if(!Array.isArray(report?.fit)) return new Map();
  if(reportFitIndexes.has(report.fit))return reportFitIndexes.get(report.fit);
  const index=new Map();
  for(const row of report.fit) {
    const id=normalizeId(row.id);
    if(id)index.set(id,index.has(id) ? null : row);
  }
  reportFitIndexes.set(report.fit,index);
  return index;
}

function fitMetric(previous,current,field) {
  const percent=value=>Number.isFinite(value) ? Math.round(value*1000000)/10000 : null;
  const before=percent(previous?.[field]), after=percent(current?.[field]);
  const delta=before!==null && after!==null ? Math.round((after-before)*10000)/10000 : null;
  const status=after===null?"missing":before===null?"new":delta>0?"up":delta<0?"down":"same";
  return {current:after,previous:before,delta,status};
}

function getReportFit(row, month=s.activeMonth) {
  const {current,previous}=fitReportPair(month), id=reportFitId(row);
  const before=reportFitIndex(previous).get(id), after=reportFitIndex(current).get(id);
  const comparable=!before?.criterionHeaders || !after?.criterionHeaders || contentSame(before.criterionHeaders,after.criterionHeaders);
  return {id,comparable,currentDate:reportFitDay(current),previousDate:reportFitDay(previous),beer:fitMetric(comparable?before:null,after,"beer"),non:fitMetric(comparable?before:null,after,"non")};
}

function fitLinkControlUI(row,index) {
  if(!s.detail?.fit?.length)return "";
  const id=reportFitId(row), valid=[...reportFitIndex(s.detail)].filter(([_,r])=>r);
  if(!valid.length)return "";
  const name=routeNorm(row.name), address=addressKey(row.address);
  const candidates=valid.filter(([_,r])=>routeNorm(r.name.split("(")[0])===name && address && address===addressKey(shopAddress(r)));
  const options=[...candidates,...valid.filter(x=>!candidates.includes(x))];
  return '<details class="fit-link"><summary>'+(id?'Сопоставление с KPI':'Сопоставить с детализацией')+'</summary><label>Точка в отчёте<select><option value="">Выберите точку</option>'+
    options.map(([k,r])=>'<option value="'+esc(k)+'" '+(id===k?'selected':'')+'>'+esc(r.name)+' · '+esc(k)+'</option>').join('')+
    '</select></label><button onclick="confirmReportFitLink('+Number(index)+',this.previousElementSibling.querySelector(\'select\').value)">Подтвердить</button></details>';
}

function confirmReportFitLink(index,id) {
  const row=routeRows(routeDate())[index];
  if(!row || !reportFitIndex(s.detail).get(id))return;
  const key=routeNorm(row.name,true)+"|"+routeNorm(row.address,true);
  if(commitState({...s,fitLinks:{...s.fitLinks,[key]:id}}))render();
}

function fitSummary(current,previous) {
  const now=reportFitIndex(current), before=reportFitIndex(previous), result={};
  for(const field of ["beer","non"]) {
    let total=0,count=0;
    const counts={up:0,down:0,same:0,new:0,missing:0};
    for(const id of new Set([...now.keys(),...before.keys()])) {
      const m=fitMetric(before.get(id),now.get(id),field);
      counts[m.status]++;
      if(m.current!==null){total+=m.current;count++;}
    }
    result[field]={...counts,count,mean:count?total/count:null};
  }
  return result;
}

function fitChangeSummaryUI(month=s.activeMonth) {
  const {current,previous}=fitReportPair(month);
  if(!current)return "<p>Нет данных FIT за месяц.</p>";
  const result=fitSummary(current,previous);
  return '<p><small>'+(previous?esc(reportFitDay(previous)||"Дата неизвестна")+" → ":"")+esc(reportFitDay(current)||"Дата неизвестна")+'</small></p>'+
    ["beer","non"].map(k=>{const d=result[k];return '<p><b>FIT '+(k==="beer"?"Beer":"NonAlco")+'</b><br>'+
      (previous?'<span class="fit-up">↑ '+d.up+'</span> · <span class="fit-down">↓ '+d.down+'</span> · без изменений '+d.same+' · новые '+d.new:'Нет истории · со значением '+d.count)+' · нет данных '+d.missing+'</p>';}).join("");
}

function fitHistoryUI(month=s.chartMonth||s.activeMonth) {
  const daily=new Map(), pair=fitReportPair(month);
  for(const r of [...(s.detailHistory||[]),pair.previous,pair.current]) {
    if(periodMonth(r?.period)===month && reportFitDay(r))daily.set(reportFitDay(r),r);
  }
  const samples=[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([day,r],i,all)=>({day,...fitSummary(r,i?all[i-1][1]:null)}));
  if(!samples.some(p=>p.beer.count||p.non.count))return '<section><h3>Динамика FIT</h3><p>Нет данных FIT за выбранный месяц.</p></section>';
  const x=d=>22+(Number(d.slice(-2))-1)*294/(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()-1);
  const y=v=>134-v*1.08,colors={beer:"#248d74",non:"#587fd6"};
  return '<section><h3>Динамика FIT</h3><small>Среднее по точкам с указанным значением. Состав точек может меняться.</small><svg viewBox="0 0 340 160" role="group" aria-label="Среднее FIT по дням" style="width:100%"><path d="M20 24V134H320 M20 80H320" fill="none" stroke="currentColor" opacity=".18"/>'+
    ["beer","non"].map(k=>{let last=null;return samples.map(p=>{const m=p[k];if(!m.count){last=null;return "";}
      const cx=x(p.day),cy=y(m.mean),line=last?'<path d="M'+last[0]+' '+last[1]+' L'+cx+' '+cy+'" stroke="'+colors[k]+'" fill="none" stroke-width="2"/>':"";
      last=[cx,cy];const label=p.day+' · FIT '+(k==="beer"?"Beer":"NonAlco")+' '+fmt(m.mean)+'% · '+m.count+' ТТ';
      return line+'<g role="button" tabindex="0" aria-label="'+label+'" onclick="this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.ownerSVGElement.nextElementSibling.textContent=this.getAttribute(\'aria-label\')}"><title>'+label+'</title><circle cx="'+cx+'" cy="'+cy+'" r="8" fill="transparent"/><circle cx="'+cx+'" cy="'+cy+'" r="3.5" fill="'+colors[k]+'"/></g>';
    }).join("");}).join("")+'</svg><output aria-live="polite">Beer — зелёный · NonAlco — синий</output><details><summary>Значения по датам</summary>'+
    samples.map(p=>'<p>'+esc(p.day)+' · '+["beer","non"].map(k=>(k==="beer"?"Beer ":"NonAlco ")+(p[k].count?fmt(p[k].mean)+'% ('+p[k].count+' ТТ)':'Нет данных')).join(' · ')+'</p>').join("")+'</details></section>';
}
