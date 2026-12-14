// Positive differences between dated cumulative reports are confirmed sales in an interval.
function outletCapacity(history) {
  const capacity={},dates={};
  for(let i=1;i<history.length;i++){
    const [day,after]=history[i],[beforeDay,before]=history[i-1];
    if(day.slice(0,7)!==beforeDay.slice(0,7))continue;
    for(const [cat,value] of Object.entries(after.totals)){
      const increase=value-before.totals[cat];
      if(increase>0){capacity[cat]=Math.max(capacity[cat]||0,increase);dates[cat]=day;}
    }
  }
  return {capacity,lastGrowth:Object.values(dates).sort().at(-1)};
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
  while(!calendarFraction(next.workCalendar,previous))previous=monoDay(previous,-1);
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
  for(const row of rows.values())if(ids.get(row.id)===1)row.capacity=outletCapacity(datedOutletSales(next,row.id)).capacity;
  next.morningPlans={...next.morningPlans,[day]:{source:next.detail.dataHash,asOf:next.detail.dataAsOf,...allocateMorning([...rows.values()],projection.items)}};
}
function morningCard(row,fit,day) {
  const key=routeKey(row),plan=s.morningPlans?.[day],values=plan?.volumes[key]||{};
  const history=fit.id?datedOutletSales(s,fit.id):[],priority=priorityForOutlet(row,fit,history);
  const sales=indexedShopSales(s.detail).get(normalizeId(fit.id))||[];
  const dates=sales.filter(v=>v.value>0 && validDate(v.date)).map(v=>v.date).sort();
  return '<div class="morning-card">'+priority.reasons.slice(0,3).map(x=>'<p>'+esc(x)+'</p>').join('')+
    '<b>Утренний план</b><div class="morning-litres">'+['BEER','CSD','Flash','Lipton'].map(cat=>'<span>'+cat+' <strong>'+ (Number.isFinite(values[cat])?forecastLit(values[cat]):'—')+'</strong></span>').join('')+'</div>'+
    (!plan?'<small>Ожидается актуальная детализация рабочего дня.</small>':Object.keys(values).length<4||Object.keys(plan.missing).length?'<small>Недостаточно подтверждённого потенциала для полного распределения.</small>':'')+
    '<p>Последняя закупка · '+esc(dates.at(-1)||'дата не подтверждена')+'</p>'+debtReminderUI(pointClient(row)?.localId)+'</div>';
}
