function currentProjection(today) {
  if(projectionCache?.state===s && projectionCache.day===today)return projectionCache.value;
  const value=kpiProjection(s,today,null);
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
  return '<section class="kpi-overview"><h2>KPI</h2>'+(p?'<small>Факт на '+esc(p.asOf)+'</small>':'<p>Загрузите детализацию текущего месяца для прогноза.</p>')+
    ['BEER','CSD','Flash','Lipton'].map(cat=>{
      const x=p?.items.find(row=>row.cat===cat),goal=x?.goal??goalFor(cat);
      const value=x??{};
      const line=(name,text)=>'<div><dt>'+name+'</dt><dd>'+text+'</dd></div>';
      const increase=x&&Number.isFinite(x.need)&&Number.isFinite(x.rate)?Math.max(0,x.need-x.rate):null;
      const advice=x?.left===0?'Цель закрыта':x?.days===0?'Рабочие дни закончились':
        increase===null?'Недостаточно данных для оценки темпа':
        increase>0?'Добавьте '+forecastLit(increase)+' в рабочий день':'Текущего темпа достаточно';
      return '<article class="simple-kpi"><header><b>'+cat+'</b><button class="goal-button" data-category="'+cat+'" onclick="openKpiGoal(this.dataset.category)">Цель '+forecastPct(goal)+'</button></header>'+
        '<strong>'+forecastPct(value.now)+'</strong><p>'+forecastLit(value.fact)+' / '+forecastLit(value.plan)+'</p><dl>'+
        line('Прогноз месяца',forecastPct(value.end))+line('До цели с учётом отгрузок',forecastLit(value.left))+
        line('Нужно в день',forecastLit(value.need))+line('Текущий темп',forecastLit(value.rate))+
        line('Вывоз завтра',forecastLit(value.tomorrowLit))+line('Рабочие дни',value.days==null?'—':fmt(value.days))+
        '</dl><p class="kpi-advice">'+advice+'</p></article>';
    }).join('')+'</section>';
}

function openKpiGoal(cat) {
  const form=document.createElement('dialog');
  form.className='goal-dialog';
  form.innerHTML='<form method="dialog"><label>Цель '+esc(cat)+', %<input type="number" min="0" max="300" step="any" required value="'+goalFor(cat)+'"></label><div class="stockchips"><button type="button">Отмена</button><button type="submit">Сохранить</button></div></form>';
  const input=form.querySelector('input');
  form.querySelector('[type=button]').onclick=()=>form.close();
  form.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    if(!input.reportValidity())return;
    form.close();
    kpiGoalSelect(cat,input.value);
  };
  form.addEventListener('close',()=>form.remove(),{once:true});
  document.body.append(form);
  form.showModal();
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

function allMonthlyOrders(state) {
  const reports={};
  for(const archive of Object.values(state.monthArchives||{}))Object.assign(reports,archive.monolit||{});
  return {...reports,...state.monolit};
}
function monthlyOrders(state,month) {
  return Object.fromEntries(Object.entries(allMonthlyOrders(state)).filter(([day])=>day.startsWith(month+'-')));
}
function ordersByDispatchMonth(state,month) {
  return Object.fromEntries(Object.entries(allMonthlyOrders(state)).filter(([day])=>shipmentDay(state.workCalendar,day,state.forecastPrefs?.ship??1).startsWith(month)));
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
    return {report,dispatch,status,probable,pending:!excluded&&!probable};
  });
  const inPeriod=shipments.filter(o=>o.dispatch.startsWith(month)&&o.dispatch<=endDate);
  const previous=state.detailPrevious?.period===detail.period?state.detailPrevious:null;
  let previousDate=previous?.dataAsOf||null;
  const fullDays=Object.values(reports).filter(r=>r.stage==='final' && r.date<=today && r.date>=monoDay(month+'-01',-14) && state.shipmentStatus?.[r.date]!=='cancelled').sort((a,b)=>a.date.localeCompare(b.date));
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
    const uncertain=sum(inPeriod.filter(o=>o.probable && !o.report.review && !isPartial(o)));
    const disputed=sum(inPeriod.filter(o=>o.report.review));
    const cancelled=sum(inPeriod.filter(o=>o.status==='cancelled' && !o.report.review));
    const confirmed=sum(inPeriod.filter(o=>o.status==='shippedNotIncluded' && !o.report.review));
    const goal=state.monthGoals?.[cat]??(cat==='Flash'?100:120);
    const points=datedKpiPoints(state,month,cat).filter(p=>p.day<=asOf),earlier=points.filter(p=>p.day<asOf).at(-1);
    const prior=previous && previous.dataAsOf<=asOf?previous.kpi.find(k=>kpiCategory(k.name)===cat):earlier?.k;
    if(!previousDate) previousDate=earlier?.day||null;
    const previousPct=prior?.plan>0?100*prior.fact/prior.plan:null;
    const samples=[];
    for(let i=1;i<points.length;i++) {
      const before=points[i-1],after=points[i];
      const n=planned.filter(d=>d>before.day&&d<=after.day).reduce((sum,d)=>sum+fractions.get(d),0);
      if(n){
        const elapsed=planned.filter(d=>d<=after.day).reduce((sum,d)=>sum+fractions.get(d),0);
        samples.push({from:before.day,days:n,delta:after.k.fact-before.k.fact,monthRate:elapsed?after.k.fact/elapsed:null});
      }
    }
    const elapsed=planned.filter(d=>d<=asOf).reduce((sum,d)=>sum+fractions.get(d),0);
    const pace=calibratedPace(samples);
    pace.monthToDate=elapsed?fact/elapsed:null;

    const expectedReports=previousDate && previousDate<asOf?inPeriod.filter(o=>{
      const reflected=monoDay(o.dispatch,lag);
      return reflected>previousDate && reflected<=asOf && state.shipmentStatus?.[o.report.date]!=='cancelled';
    }):[];
    const expectedDelta=sum(expectedReports);
    const reconciliation=prior && expectedReports.length ? {from:previousDate,to:asOf,expected:expectedDelta,
      actual:fact-prior.fact,difference:fact-prior.fact-expectedDelta,
      within:Math.abs(fact-prior.fact-expectedDelta)<=(state.reconciliationTolerance??1)}:null;
    const blend=blendedOrderPace(samples,fullDays,cat,state.workCalendar,today,pace.rate);
    const {rate,orderRate}=blend;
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
      days,rate,pace,orderRate,orderWeight:blend.weight,orderTrials:blend.trials,trend,confidence,reconciliation,need:requiredDailyVolume(target,fact,pending,days),
      end:monthLit===null?null:pct(monthLit),monthLit,
      uncertain,disputed,cancelled,confirmed,sellin:sum(pendingOrders,true),samples:samples.length,variance:monthLit!==null&&target!==null?monthLit-target:null}];
  });
  return {asOf,previousDate,today,tomorrow,endDate,workDates,days:available,items};
}
