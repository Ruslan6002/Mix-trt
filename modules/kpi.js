function currentProjection(today) {
  if(projectionCache?.state===s && projectionCache.day===today)return projectionCache.value;
  const value=kpiProjection(s,today,routeRows);
  projectionCache={state:s,day:today,value};
  return value;
}

function kpiGoalSelect(cat,value) {
  const n=Number(value);
  if(!kpiCategory(cat)||!Number.isFinite(n)||n<0||n>300) return;
  if(commitState({...s,monthGoals:{...s.monthGoals,[cat]:n}})) render();
}

function kpiProjectionUI() {
  const p=currentProjection(new Date().toLocaleDateString('sv-SE'));
  if(!p) return '<section><h3>Прогноз KPI</h3><p>Ожидается датированная детализация текущего месяца.</p><button onclick="go(6)">Загрузить отчёт</button></section>';
  const cards=p.items.map(x=>{
    const goals=[90,100,120].map(v=>'<button aria-pressed="'+(v===x.goal)+'" class="'+(v===x.goal?'selected':'')+'" onclick="kpiGoalSelect(\''+x.cat+'\','+v+')">'+v+'%</button>').join('');
    return '<article class="task forecast-card"><div class="stocktop"><h3>'+(x.cat==='CSD'?'CSD / Pepsi':x.cat)+'</h3><b>'+forecastPct(x.now)+'</b></div>'+
      '<small>Цель '+forecastPct(x.goal)+'</small><div class="stockchips">'+goals+'</div>'+
      '<div class="grid"><div><small>После вывоза</small><h3>'+forecastPct(x.next)+'</h3></div><div><small>Конец месяца</small><h3>'+forecastPct(x.end)+'</h3></div></div>'+
      '<p>'+forecastLit(x.fact)+' из '+forecastLit(x.plan)+' · '+signedChange(x.deltaLit,'л')+'</p>'+
      '<details><summary>Темп, заявки и сценарии</summary>'+reconciliationUI(x.reconciliation)+'<p>Заявки сегодня · '+(x.hasToday?forecastLit(x.todayLit):'Нет отчёта')+
      '<br>Ожидаемый вывоз завтра · '+forecastLit(x.tomorrowLit)+'<br>Ожидается в этом месяце · '+forecastLit(x.pending)+' (Sell-in '+forecastLit(x.sellin)+')'+
      '<br>Предположительно учтено · '+forecastLit(x.uncertain)+'</p><p>До цели от факта · '+forecastLit(x.leftFromFact)+'<br>С учётом ожидаемого · '+forecastLit(x.left)+
      '<br>Достоверность · '+esc(x.confidence)+'<br>Изменение темпа (3 против 10 рабочих дней) · '+signedChange(x.trend,'л/день')+'<br>Темп итоговых заявок · '+forecastLit(x.orderRate)+'<br>Актуальный темп · '+forecastLit(x.rate)+'/раб. день<br>Нужно в день для новых заявок · '+(x.days===0 && x.left>0?'Рабочие дни закончились':forecastLit(x.need))+'</p><p>Среднее по интервалам · '+forecastLit(x.pace.mean)+'<br>Последние 3 / 5 / 10 рабочих дней · '+[x.pace.last3,x.pace.last5,x.pace.last10].map(forecastLit).join(' / ')+'</p>'+
      (x.end===null?'<p>Недостаточно данных для прогноза закрытия.</p>':'<p>Консервативный · '+forecastPct(x.low)+'<br>Наиболее вероятный · '+forecastPct(x.end)+'<br>Оптимистичный · '+forecastPct(x.high)+'<br>К цели · '+signedChange(x.variance,'л')+'</p>')+
      '<label>Своя цель, %<input type="number" min="0" max="300" value="'+x.goal+'" onchange="if(this.value)kpiGoalSelect(\''+x.cat+'\',this.value)"></label>'+
      categoryUnitsUI(x.cat,x.left??0,x.days)+'</details></article>';
  });
  return '<section><h3>Прогноз KPI</h3><small>Факт на '+p.asOf+' · рабочих дней для новых заявок '+p.days+'</small>'+cards.join('')+
    '<details><summary>Сравнение детализаций</summary>'+kpiComparisonUI(p)+'</details>'+
    '<details><summary>Как рассчитан прогноз</summary><p>Даты вывоза и отражения задаются в настройках. Заявка исключается из ожидаемых, когда её расчётная дата отражения достигнута в загруженной детализации. Спорные отчёты можно уточнить в истории Monolit.</p>'+
    '<p>Заявки относятся к месяцу вывоза. В прогноз после завтрашнего вывоза входят ожидаемые заявки этого месяца со сроком до завтра. Sell-in входит в объём один раз.</p>'+
    '<p>При наличии трёх проверочных интервалов выбирается наименьшая суммарная абсолютная ошибка последовательных прогнозов между общим средним, пятидневным средним и медианой окон. При короткой истории темп — медиана доступных средних по всем интервалам и окнам в 3, 5 и 10 рабочих дней. При трёх итоговых Monolit за последние 14 дней темп усредняется с медианой до пяти последних итоговых заявок. Равные веса — рабочее допущение. Заявки за сегодня вычитаются из оставшейся возможности сегодняшнего дня. Разброс — медианное абсолютное отклонение интервальных темпов. Это расчётные сценарии без оценки вероятности. Для новых заявок остаются рабочие дни без итогового Monolit, если вывоз успевает до конца месяца.</p></details>'+
    '<details><summary>История прогнозов</summary>'+forecastHistoryUI()+'<button onclick="saveForecast()">Сохранить прогноз</button></details></section>';
}

function kpiComparisonUI(p){
  if(!p?.previousDate) return '<p>Нет предыдущей датированной детализации за этот месяц.</p>';
  return '<p>'+esc(p.previousDate)+' → '+esc(p.asOf)+'</p>'+p.items.map(x=>'<p><b>'+x.cat+'</b> · '+forecastLit(x.previousFact)+' → '+forecastLit(x.fact)+' ('+signedChange(x.deltaLit,'л')+')<br>'+forecastPct(x.previousPct)+' → '+forecastPct(x.now)+' ('+signedChange(x.deltaPP,'п.п.')+')</p>').join('');
}

function goalFor(name) {
  return s.monthGoals?.[name] ?? (/flash/i.test(name) ? 100 : 120);
}

function kpiCategory(name) {
  const labels = {beer:"BEER", flash:"Flash", csd:"CSD", pepsi:"CSD", "csd / pepsi":"CSD", lipton:"Lipton"};
  return Object.hasOwn(labels,String(name).trim().toLowerCase()) ? labels[String(name).trim().toLowerCase()] : null;
}

function datedKpiPoints(state, month, cat) {
  const byDay=new Map();
  function add(day,rows) {
    if(!validDate(day)||day.slice(0,7)!==month) return;
    const k=rows?.find(k=>kpiCategory(k.name)===cat);
    if(k && Number.isFinite(k.fact) && Number.isFinite(k.plan)) byDay.set(day,{day,k});
  }
  for(const r of state.detailHistory||[]) if(periodMonth(r.period)===month) add(r.dataAsOf,r.kpi);
  for(const [day,rows] of Object.entries(state.kpiSnapshots?.[month]||{})) add(day,rows);
  for(const r of [state.monthArchives?.[month]?.detail,state.detail])
    if(r && periodMonth(r.period)===month) add(r.dataAsOf,r.kpi);
  return [...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day));
}

function salesVolume(report,cat,promoOnly=false) {
  return (report?.rows||[]).reduce((n,row)=>n+(row.cat===cat && (!promoOnly||row.promo)?row.lit:0),0);
}

function monthlyOrders(state,month) {
  return {...state.monthArchives?.[month]?.monolit,...Object.fromEntries(Object.entries(state.monolit||{}).filter(([day])=>day.startsWith(month+'-')))};
}

function kpiProjection(state,today,route,horizon) {
  const month=today.slice(0,7),detail=state.detail,asOf=detail?.dataAsOf||state.forecastDate;
  if(periodMonth(detail?.period)!==month||!validDate(asOf)||asOf.slice(0,7)!==month||asOf>today) return null;
  const ship=state.forecastPrefs?.ship??1,lag=state.forecastPrefs?.lag??1,tomorrow=monoDay(today,1);
  const monthEnd=month+'-'+new Date(+month.slice(0,4),+month.slice(5,7),0).getDate();
  const endDate=horizon && horizon<monthEnd?horizon:monthEnd;
  const reports={...monthlyOrders(state,monoDay(month+'-01',-1).slice(0,7)),...monthlyOrders(state,month)};
  const planned=[],fractions=new Map();
  for(let d=month+'-01';d<=endDate;d=monoDay(d,1)) {const f=calendarFraction(state.workCalendar,d);fractions.set(d,f);if(f>0)planned.push(d);}
  // Only explicitly final reports close the order opportunity.
  const workDates=planned.filter(d=>d>=today&&shipmentDay(state.workCalendar,d,ship)<=endDate);
  const orderDates=workDates.filter(d=>reports[d]?.stage!=='final');
  const shipments=Object.values(reports).filter(r=>validDate(r.date)&&r.date<=today).map(report=>{
    const dispatch=shipmentDay(state.workCalendar,report.date,ship),reflected=monoDay(dispatch,lag),status=state.shipmentStatus?.[report.date]||'unknown';
    const excluded=state.monoIncluded?.[report.date]||status==='cancelled';
    const probable=!excluded&&(report.review || (status==='unknown'&&reflected<=asOf));
    return {report,dispatch,probable,pending:!excluded&&!probable};
  });
  const inPeriod=shipments.filter(o=>o.dispatch.startsWith(month)&&o.dispatch<=endDate);
  const previous=state.detailPrevious?.period===detail.period?state.detailPrevious:null;
  let previousDate=previous?.dataAsOf||null;
  const fullDays=Object.values(reports).filter(r=>r.stage==='final' && r.date<=today && r.date>=monoDay(today,-14) && state.shipmentStatus?.[r.date]!=='cancelled').sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  const available=orderDates.reduce((sum,d)=>sum+fractions.get(d),0);
  const items=detail.kpi.flatMap(k=>{
    const cat=kpiCategory(k.name);
    if(!cat||!Number.isFinite(k.fact)||!Number.isFinite(k.plan)) return [];
    const fact=k.fact,plan=k.plan,pct=v=>plan>0?100*v/plan:null;
    const sum=(os,promo=false)=>os.reduce((n,o)=>n+salesVolume(o.report,cat,promo),0);
    const isPartial=o=>o.report.accounted?.[cat] && !o.report.review && !state.monoIncluded?.[o.report.date] && state.shipmentStatus?.[o.report.date]!=='cancelled';
    const pendingVolume=o=>{const total=salesVolume(o.report,cat);return isPartial(o)?Math.max(0,total-o.report.accounted[cat].lit):total;};
    const pendingSum=os=>os.reduce((n,o)=>n+pendingVolume(o),0);
    const pendingOrders=inPeriod.filter(o=>o.pending || isPartial(o)),pending=pendingSum(pendingOrders);
    const eligible=pendingOrders.filter(o=>o.dispatch<=tomorrow);
    const tomorrowLit=pendingSum(shipments.filter(o=>(o.pending||isPartial(o))&&o.dispatch===tomorrow));
    const uncertain=sum(inPeriod.filter(o=>o.probable && !isPartial(o))),goal=state.monthGoals?.[cat]??(cat==='Flash'?100:120);
    const points=datedKpiPoints(state,month,cat).filter(p=>p.day<=asOf),earlier=points.filter(p=>p.day<asOf).at(-1);
    const prior=previous && previous.dataAsOf<=asOf?previous.kpi.find(k=>kpiCategory(k.name)===cat):earlier?.k;
    if(!previousDate) previousDate=earlier?.day||null;
    const previousPct=prior?.plan>0?100*prior.fact/prior.plan:null;
    const samples=[];
    for(let i=1;i<points.length;i++) {
      const before=points[i-1],after=points[i];
      const n=planned.filter(d=>d>before.day&&d<=after.day).reduce((sum,d)=>sum+fractions.get(d),0);
      if(n) samples.push({days:n,delta:after.k.fact-before.k.fact});
    }
    const elapsed=planned.filter(d=>d<=asOf).reduce((sum,d)=>sum+fractions.get(d),0);
    const pace=calibratedPace(samples);
    pace.monthToDate=elapsed?fact/elapsed:null;
    if(Number.isFinite(pace.monthToDate) && samples.length && pace.model==='mean')pace.rate=pace.monthToDate;
    const expectedReports=previousDate && previousDate<asOf?inPeriod.filter(o=>{
      const reflected=monoDay(o.dispatch,lag);
      return reflected>previousDate && reflected<=asOf && state.shipmentStatus?.[o.report.date]!=='cancelled';
    }):[];
    const expectedDelta=sum(expectedReports);
    const reconciliation=prior && expectedReports.length ? {from:previousDate,to:asOf,expected:expectedDelta,
      actual:fact-prior.fact,difference:fact-prior.fact-expectedDelta,
      within:Math.abs(fact-prior.fact-expectedDelta)<=(state.reconciliationTolerance??1)}:null;
    const bookedRates=fullDays.map(r=>salesVolume(r,cat)/(calendarFraction(state.workCalendar,r.date)||1)).sort((a,b)=>a-b);
    const orderRate=bookedRates.length>=3?(bookedRates[(bookedRates.length-1)>>1]+bookedRates[bookedRates.length>>1])/2:null;
    // A new order is evidence of pace, never an extra forecast shipment.
    const rate=pace.rate!==null && orderRate!==null ? (pace.rate+orderRate)/2 : pace.rate;
    const trend=pace.last3===null || pace.last10===null?null:pace.last3-pace.last10;
    const confidence=samples.length<3?'Мало сопоставимых интервалов':asOf<monoDay(today,-3)?'Детализация требует обновления':'По наблюдаемым интервалам';

    const days=available,baseline=fact+pending;
    const bookedToday=orderDates.includes(today)?Math.max(0,salesVolume(reports[today],cat)):0;
    const future=r=>days ? r*(days-(orderDates.includes(today)?calendarFraction(state.workCalendar,today):0)) + (orderDates.includes(today)?Math.max(0,r*calendarFraction(state.workCalendar,today)-bookedToday):0) : 0;
    const estimable=(days===0 && planned.length>0)||samples.length>=2;
    const monthLit=estimable?baseline+future(rate??0):null;
    const target=plan>0?plan*goal/100:null,left=target===null?null:Math.max(0,target-baseline);
    return [{cat,goal,plan,fact,now:pct(fact),previousFact:prior?.fact??null,previousPct,
      deltaLit:prior?fact-prior.fact:null,deltaPP:previousPct!==null&&plan>0?pct(fact)-previousPct:null,
      pending,todayLit:salesVolume(reports[today],cat),hasToday:!!reports[today],tomorrowLit,
      next:pct(fact+pendingSum(eligible)),afterPending:baseline,left,leftFromFact:target===null?null:Math.max(0,target-fact),
      days,rate,pace,orderRate,trend,confidence,reconciliation,need:requiredDailyVolume(target,fact,pending,days),
      end:monthLit===null?null:pct(monthLit),monthLit,
      low:estimable?pct(baseline+future(rate-pace.spread)):null,
      high:estimable?pct(baseline+future(rate+pace.spread)):null,
      uncertain,sellin:sum(pendingOrders,true),samples:samples.length,variance:monthLit!==null&&target!==null?monthLit-target:null}];
  });
  return {asOf,previousDate,today,tomorrow,endDate,workDates,days:available,items};
}
