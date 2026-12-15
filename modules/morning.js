function latestSalesReports(state,day) {
  // Each detail replaces the preceding cumulative report for its own month.
  const reports=new Map();
  for(const detail of [...Object.values(state.monthArchives||{}).map(a=>a.detail),...(state.detailHistory||[]),state.detailPrevious,state.detail]){
    if(!detail || !validDate(detail.dataAsOf) || detail.dataAsOf>day)continue;
    const month=periodMonth(detail.period),prev=reports.get(month);
    if(!prev||detail.dataAsOf>=prev.dataAsOf)reports.set(month,detail);
  }
  return reports;
}
function historicalOutletCapacity(state,id,day) {
  const dates=new Map();
  for(const [month,report] of latestSalesReports(state,day)){
    for(const row of indexedShopSales(report).get(normalizeId(id))||[]){
      if(!validDate(row.date)||!row.date.startsWith(month+'-')||row.date>report.dataAsOf)continue;
      if(!dates.has(row.date))dates.set(row.date,[]);
      dates.get(row.date).push(row);
    }
  }
  const sums={},counts={};
  for(const rows of dates.values())for(const [cat,n] of Object.entries(measuredSales(rows).totals)){
    if(n>0){sums[cat]=(sums[cat]||0)+n;counts[cat]=(counts[cat]||0)+1}
  }
  return Object.fromEntries(Object.entries(sums).map(([cat,n])=>[cat,n/counts[cat]]));
}
function allocateMorning(rows,items) {
  const volumes={},missing={};
  for(const row of rows)volumes[row.key]={};
  for(const {cat,need} of items){
    if(!Number.isFinite(need))continue;
    const eligible=rows.filter(row=>row.capacity[cat]>0);
    const total=eligible.reduce((n,row)=>n+row.capacity[cat],0);
    const target=Math.min(Math.max(0,need),total);
    let used=0,weight=0;
    for(const row of eligible){
      weight+=row.capacity[cat];
      const cumulative=Math.round(100*target*weight/total);
      volumes[row.key][cat]=(cumulative-used)/100;used=cumulative;
    }
    if(need-target>0.005)missing[cat]=need-target;
  }
  return {volumes,missing};
}
function freezeMorning(next,day) {
  if(next.morningPlans?.[day] || next.activeMonth!==day.slice(0,7) || !calendarFraction(next.workCalendar,day))return;
  let previous=monoDay(day,-1);
  for(let i=0;i<366 && !calendarFraction(next.workCalendar,previous);i++)previous=monoDay(previous,-1);
  if(!validDate(next.detail?.dataAsOf)||next.detail.dataAsOf<previous||next.detail.dataAsOf>day)return;
  const projection=kpiProjection(next,day,routeRows);
  if(!projection)return;
  const rows=new Map(),ids=new Map();
  for(const row of routeRows(day)){
    const key=routeKey(row),id=reportFitId(row);
    if(rows.has(key))continue;
    rows.set(key,{key,id,capacity:{}});
    if(id)ids.set(id,1+(ids.get(id)||0));
  }
  for(const row of rows.values())if(ids.get(row.id)===1)row.capacity=historicalOutletCapacity(next,row.id,day);
  next.morningPlans={...next.morningPlans,[day]:{source:next.detail.dataHash,asOf:next.detail.dataAsOf,...allocateMorning([...rows.values()],projection.items)}};
}
function morningCard(row,fit,day) {
  const key=routeKey(row),plan=s.morningPlans?.[day],values=plan?.volumes[key]||{};
  const history=fit.id?datedOutletSales(s,fit.id):[],priority=priorityForOutlet(row,fit,history);
  const sales=[...latestSalesReports(s,day).values()].flatMap(report=>(indexedShopSales(report).get(normalizeId(fit.id))||[]).filter(v=>v.date<=report.dataAsOf));
  const dates=sales.filter(v=>v.value>0 && validDate(v.date)).map(v=>v.date).sort();
  return '<div class="morning-card">'+priority.reasons.slice(0,3).map(x=>'<p>'+esc(x)+'</p>').join('')+
    '<b>Утренний план</b><div class="morning-litres">'+['BEER','CSD','Flash','Lipton'].map(cat=>'<span>'+cat+' <strong>'+ (Number.isFinite(values[cat])?forecastLit(values[cat]):'—')+'</strong></span>').join('')+'</div>'+
    (!plan?'<small>Ожидается актуальная детализация рабочего дня.</small>':Object.keys(values).length<4||Object.keys(plan.missing).length?'<small>Недостаточно подтверждённого потенциала для полного распределения.</small>':'')+
    (priority.overdue>0?'<p class="warning">Просроченная ДЗ · '+fmt(priority.overdue)+' ₸</p>':'')+'<p>Последняя закупка · '+esc(dates.at(-1)||'дата не подтверждена')+'</p>'+debtReminderUI(pointClient(row)?.localId)+'</div>';
}
