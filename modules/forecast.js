// Forecast calculations shared by the PWA and the offline regression tests.
function requiredDailyVolume(target, fact, pending, days) {
  if (!Number.isFinite(target)) return null;
  const left = Math.max(0, target - fact - pending);
  return left === 0 ? 0 : days > 0 ? left / days : null;
}

function evaluateForecast(row, points, targetDate) {
  const exact = points.find(p => p.day === targetDate);
  if (!exact || !Number.isFinite(row.likely)) return null;
  const actual = exact.k.fact;
  const error = row.likely - actual;
  const actualPct = exact.k.plan > 0 ? actual * 100 / exact.k.plan : null;
  const forecastPct = row.plan > 0 ? row.likely * 100 / row.plan : null;
  return {
    actual, error, absolute: Math.abs(error),
    percentage: actual === 0 ? null : Math.abs(error / actual) * 100,
    pp: actualPct === null || forecastPct === null ? null : forecastPct - actualPct,
    inRange: Number.isFinite(row.conservative) && Number.isFinite(row.optimistic)
      ? row.conservative <= actual && actual <= row.optimistic : null
  };
}

function salesPace(samples) {
  // Use complete observed intervals. Never split an interval into invented daily sales.
  const average = list => {
    const days = list.reduce((sum, sample) => sum + sample.days, 0);
    return days ? list.reduce((sum, sample) => sum + sample.delta, 0) / days : null;
  };
  const recent = limit => {
    let days = 0, index = samples.length;
    while (index && days + samples[index - 1].days <= limit) days += samples[--index].days;
    return average(samples.slice(index));
  };
  const mean = samples.at(-1)?.monthRate ?? average(samples), last3 = recent(3), last5 = recent(5), last10 = recent(10);
  const candidates = [mean, last3, last5, last10].filter(Number.isFinite).sort((a,b)=>a-b);
  if (!candidates.length) return {mean, last3, last5, last10, rate:null};
  const median = sorted => (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  const rate = median(candidates);
  return {mean, last3, last5, last10, rate};
}

function calibratedPace(samples) {
  const pace=salesPace(samples);
  const errors={mean:0,rate:0,last5:0};
  let comparisons=0;
  // Walk forward: score the next whole interval using only earlier intervals.
  for(let i=3;i<samples.length;i++) {
    const prior=salesPace(samples.slice(0,i)), next=samples[i];
    if(!Object.keys(errors).every(key=>Number.isFinite(prior[key])))continue;
    comparisons++;
    for(const key of Object.keys(errors))errors[key]+=Math.abs(prior[key]*next.days-next.delta);
  }
  let model='rate';
  if(comparisons>=3) for(const key of Object.keys(errors)) if(errors[key]<errors[model])model=key;
  const rate=pace[model];
  return {...pace,rate,model,comparisons};
}

function blendedOrderPace(samples,reports,category,calendar,today,statisticalRate) {
  const daily=reports.map(r=>({day:r.date,rate:salesVolume(r,category)/(calendarFraction(calendar,r.date)||1)}));
  function booked(day) {
    const rates=daily.filter(r=>r.day<=day && r.day>=monoDay(day,-14)).slice(-5)
      .map(r=>r.rate).sort((a,b)=>a-b);
    return rates.length<3?null:(rates[(rates.length-1)>>1]+rates[rates.length>>1])/2;
  }
  const orderRate=booked(today);
  if(orderRate===null || statisticalRate===null)return {orderRate,rate:statisticalRate,weight:0,trials:0};
  const weights=[0,0.25,0.5,0.75,1],errors=weights.map(()=>0);
  let trials=0;
  for(let i=2;i<samples.length;i++){
    const next=samples[i],orders=booked(next.from),prior=calibratedPace(samples.slice(0,i)).rate;
    if(orders===null || prior===null)continue;
    trials++;
    weights.forEach((w,j)=>{errors[j]+=Math.abs(((1-w)*prior+w*orders)*next.days-next.delta);});
  }
  const weight=trials>=3?weights[errors.indexOf(Math.min(...errors))]:0.5;
  return {orderRate,rate:statisticalRate*(1-weight)+orderRate*weight,weight,trials};
}

function forecastControls() {
  const p = s.forecastPrefs || {};
  return (
    '<section><h3>Уточнение прогноза</h3>'+calendarUI()+'<label>Допуск сверки, л<input type="number" min="0" step="0.1" value="'+(s.reconciliationTolerance??1)+'" onchange="if(this.value && +this.value>=0 && commitState({...s,reconciliationTolerance:+this.value}))render()"></label><label>Дней от заявки до отгрузки</label><input type="number" min="0" max="7" value="' +
    (p.ship ?? 1) +
    '" onchange="setForecastPref(\'ship\',this.value)"><label>Дней от отгрузки до детализации</label><input type="number" min="0" max="7" value="' +
    (p.lag ?? 1) +
    '" onchange="setForecastPref(\'lag\',this.value)"><small>Настраиваемые допущения, не подтверждённые правила KPI. Старые неотмеченные отчёты показываются отдельно, чтобы не удваивать факт.</small></section>'
  );
}

function setForecastPref(key, value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 7) return;
  if (commitState({ ...s, forecastPrefs: { ...s.forecastPrefs, [key]: n } }))
    render();
}

function forecastPct(v) {return v==null?'—':fmt(v)+'%';}

function forecastLit(v) {return v==null?'—':fmt(v)+' л';}

function signedChange(v,unit) {return v==null?'Нет истории':(v>0?'+':'')+fmt(v)+' '+unit;}

function reviewedReports(day) {
  const report=s.monolit?.[day],archive=s.monthArchives?.[day.slice(0,7)];
  if(!report?.review)return {};
  const updated={...report,review:false};
  return {monolit:{...s.monolit,[day]:updated},...(archive?.monolit?.[day]?{monthArchives:{...s.monthArchives,[day.slice(0,7)]:{...archive,monolit:{...archive.monolit,[day]:updated}}}}:{})};
}

function setShipmentStatus(day, value) {
  if (
    !validDate(day) ||
    !["unknown", "notIncluded", "shippedNotIncluded", "cancelled"].includes(
      value,
    )
  )
    return;
  if (
    commitState({ ...s,...reviewedReports(day), shipmentStatus: { ...s.shipmentStatus, [day]: value } })
  )
    render();
}

function forecastChangeReason(previous,next) {
  const inputs = [
    ['detail','Детализация KPI'],['monolit','Отчёт Monolit'],['monoIncluded','Учёт отгрузки'],
    ['shipmentStatus','Статус отгрузки'],['monthGoals','Цель KPI'],['workCalendar','Рабочий календарь'],
    ['forecastPrefs','Задержки отгрузок']
  ];
  return inputs.find(([key])=>previous[key]!==next[key])?.[1];
}

function appendForecastSnapshot(state,reason,today=new Date().toLocaleDateString('sv-SE')) {
  const p=kpiProjection(state,today,null);
  if(!p || !p.items.length) return state;
  const month=today.slice(0,7);
  const reports={...monthlyOrders(state,monoDay(month+'-01',-1).slice(0,7)),...monthlyOrders(state,month)};
  const sources={detail:state.detail.dataHash||p.asOf,
    calendar:structuredClone(state.workCalendar||{}),goals:{...state.monthGoals},delays:{...state.forecastPrefs},
    monolit:Object.values(reports)
    .filter(r=>validDate(r.date)&&r.date<=today&&shipmentDay(state.workCalendar,r.date,state.forecastPrefs?.ship??1).startsWith(month))
    .map(r=>[r.date,r.receipts?.at(-1)||r.total,r.stage||'unknown',state.shipmentStatus?.[r.date]||'unknown',!!state.monoIncluded?.[r.date],r.accounted||null]).sort((a,b)=>a[0].localeCompare(b[0]))};
  const rows=p.items.map(x=>({...x,target:x.plan*x.goal/100,likely:x.monthLit,
    conservative:null,optimistic:null}));
  const history=state.forecastHistory||[],prev=history.at(-1);
  if(prev?.day===today && prev.algorithm==='pace-2' && contentSame(prev.rows,rows) && contentSame(prev.sources,sources)) return state;
  const initial=!history.some(h=>h.month===month && h.workWeights);
  const workWeights={};
  if(initial)for(let d=month+'-01';d<=p.endDate;d=monoDay(d,1)){
    const weight=calendarFraction(state.workCalendar,d);
    if(weight>0 && shipmentDay(state.workCalendar,d,state.forecastPrefs?.ship??1)<=p.endDate)workWeights[d]=weight;
  }
  const entry={...(initial?{workWeights}:{}),at:new Date().toISOString(),day:today,month,targetDate:p.endDate,algorithm:'pace-2',dayFraction:calendarFraction(state.workCalendar,today),reason,sources,rows};
  return {...state,forecastHistory:[...history,entry]};
}

function refreshForecastDay() {
  const day=new Date().toLocaleDateString('sv-SE');
  if(s.forecastHistory?.at(-1)?.day===day) return;
  const next=appendForecastSnapshot(s,'Первое открытие за день',day);
  if(next!==s) commitState(next);
}

function forecastAccuracyUI() {
  const totals=new Map(),lookup=new Map();
  for(const h of s.forecastHistory||[])for(const row of h.rows){
    const cat=kpiCategory(row.cat);
    if(!cat)continue;
    const key=h.month+'/'+cat;
    if(!lookup.has(key))lookup.set(key,datedKpiPoints(s,h.month,cat));
    const result=evaluateForecast(row,lookup.get(key),h.targetDate);
    if(!result)continue;
    const t=totals.get(cat)||{count:0,error:0,absolute:0};
    t.count++; t.error+=result.error; t.absolute+=result.absolute; totals.set(cat,t);
  }
  return [...totals].map(([cat,t])=>'<p><b>'+esc(cat)+'</b> · '+t.count+' оценок · средняя ошибка '+forecastLit(t.absolute/t.count)+
    ' · смещение '+signedChange(t.error/t.count,'л')+'</p>').join('')||'<p>Пока нет прогнозов с подтверждённым фактом.</p>';
}
