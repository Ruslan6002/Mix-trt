function reportAge(date,today,calendar,working) {
  if(!validDate(date)||date>today)return null;
  if(!working)return (Date.parse(today)-Date.parse(date))/86400000;
  // Daily thresholds in settings are capped at one year.
  let elapsed=0;
  for(let d=today;d>date && elapsed<=366;d=monoDay(d,-1))
    if(calendarFraction(calendar,d)>0)elapsed++;
  return elapsed;
}
function reportHealth(state,now=new Date()) {
  const today=now.toLocaleDateString('sv-SE'),dueHour=state.receiptHour??9;
  const windowKey=today+'/'+(now.getHours()<dueHour);
  if(healthCache?.state===state && healthCache.windowKey===windowKey)return healthCache.rows;
  const monoDayKey=Object.keys(state.monolit||{}).filter(validDate).sort().at(-1);
  const debtDate=state.debtReport?.date?.replace(/^(\d\d)\.(\d\d)\.(\d{4})$/,'$3-$2-$1');
  const reports=[
    ['detail','Детализация',state.detail,state.detail?.dataAsOf,1,true],
    ['fit','FIT',state.detail?.fit?.length,state.detail?.dataAsOf,1,true],
    ['monolit','Monolit',monoDayKey,monoDayKey,1,true],
    ['stock','Склад',state.stockReport,state.stockReport?.sourceDate,1,true],
    ['price','Прайс',state.priceBook,state.priceBook?.sourceDate,30,false],
    ['debt','Задолженность',state.debtReport,debtDate,7,false],
    ['clients','Клиентская база',state.clients?.length,state.clientSourceDate,30,false]
  ];
  const rows=reports.map(([key,name,exists,date,limit,daily])=>{
    const max=state.reportAgeLimits?.[key]??limit;
    const expected=daily && (now.getHours()<dueHour || !calendarFraction(state.workCalendar,today));
    const age=reportAge(date,today,state.workCalendar,daily);
    const status=!exists?(expected?'Ожидается обновление':'Отсутствует'):
      !validDate(date)?'Дата неизвестна':age===null?'Ошибка':
      age>max?'Устаревший':expected&&age>0?'Ожидается обновление':'Актуальный';
    const labels={detail:'Детализация KPI',fit:'Детализация KPI',monolit:'Monolit',stock:'Склад',price:'Прайс',debt:'Выписка ДЗ'};
    const receipt=(state.salesImportLog||[]).findLast(r=>key==='clients'?/маршрут|клиент/i.test(r.type):r.type===labels[key]);
    return {key,name,date:validDate(date)?date:null,receivedAt:receipt?.at||null,max,status,age};
  });
  healthCache={state,windowKey,rows};
  return rows;
}
var healthCache;
function timeAnomalies(state,now) {
  const out=[], intervals=[];
  const add=(id,subject,description)=>out.push({id:'timer/'+id,category:'Маршрут',subject,description,action:'Проверьте время в истории маршрута',level:'Требует внимания'});
  const day=new Date(now).toLocaleDateString('sv-SE');
  const typical=(state.travelHistory||[]).map(t=>t.ms/60000).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
  const travelLimit=Math.min(state.travelLimit||30,typical.length>=5?Math.max(5,typical[Math.floor(typical.length/2)]*3):Infinity);
  function check(kind,id,start,end,date,active) {
    const a=typeof start==='number'?start:Date.parse(start), b=active?now:typeof end==='number'?end:Date.parse(end);
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return add(id+'/order',date,'Нарушена последовательность времени');
    intervals.push({id:kind+id,a,b,date});
    if(active && date<day)add(id+'/previous',date,kind+' остался активным с предыдущего дня');
    else if((b-a)/60000>(kind==='Визит'?(state.visitLimit||13):travelLimit))add(kind+id+'/length',date,kind+' превысил порог длительности');
  }
  for(const v of state.visitHistory||[])if(!v.voided)check('Визит',v.id,v.startedAt,v.endedAt,v.day,false);
  for(const t of state.travelHistory||[])check('Переезд',t.startedAt,t.startedAt,t.endedAt,t.day,false);
  if(state.activeVisit){const v=state.activeVisit;check('Визит',v.id,v.startedAt,null,v.day,true);}
  if(state.travelStarted)check('Переезд',state.travelStarted,state.travelStarted,null,state.travelDay||day,true);
  intervals.sort((a,b)=>a.a-b.a);
  let previous;
  for(const v of intervals){
    if(previous && previous.b>v.a)add(previous.id+'/'+v.id,v.date,'Интервалы учёта времени пересекаются');
    if(!previous||v.b>previous.b)previous=v;
  }
  return out;
}
