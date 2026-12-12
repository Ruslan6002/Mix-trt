var chartCache;
function chartUI() {
  const day=new Date().toLocaleDateString('sv-SE');
  if(chartCache?.state===s && chartCache.day===day && chartCache.month===s.chartMonth && chartCache.cat===s.chartCat)return chartCache.html;
  const html=buildChartUI(day);
  chartCache={state:s,day,month:s.chartMonth,cat:s.chartCat,html};
  return html;
}
function buildChartUI(today) {
  const current = today.slice(0,7);
  const months = [...new Set([current,...Object.keys(s.kpiSnapshots||{}),...Object.keys(s.monthArchives||{}),...Object.keys(s.monolit||{}).map(d=>d.slice(0,7))])].filter(m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)).sort().reverse();
  const month = months.includes(s.chartMonth) ? s.chartMonth : current;
  const cat = kpiCategory(s.chartCat) || 'BEER';
  const points = datedKpiPoints(s, month, cat), last = points.at(-1);
  const proj = month===current ? currentProjection(today) : null;
  const p = proj?.items.find(v=>v.cat===cat);
  const monthEnd = new Date(+month.slice(0,4),+month.slice(5,7),0).getDate();
  const opening=(s.forecastHistory||[]).find(h=>h.month===month&&h.day)?.rows.find(r=>r.cat===cat);
  const goalLit = opening?.target ?? (points[0]?.k.plan>0 && month===current ? points[0].k.plan*goalFor(cat)/100 : null);
  const values = [0,goalLit,p?.plan*p?.goal/100,p?.monthLit,...points.map(v=>v.k.fact),p?.next==null?null:p.next*p.plan/100].filter(Number.isFinite);
  const min=Math.min(...values), max=Math.max(min+1,...values);
  const x=day=>34+(+day.slice(8)-1)/(monthEnd-1)*268, y=value=>145-(value-min)/(max-min)*121;
  const path=(ds,stroke,dash='')=>'<path d="'+ds+'" fill="none" stroke="'+stroke+'" stroke-width="2.5" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
  const line=points.map((v,i)=>(i?'L':'M')+x(v.day)+' '+y(v.k.fact)).join(' ');
  const observed=points.map(v=>'<circle tabindex="0" role="button" aria-label="'+v.day+' · '+fmt(v.k.fact)+' л" cx="'+x(v.day)+'" cy="'+y(v.k.fact)+'" r="5" fill="#29886e" data-day="'+v.day+'" data-lit="'+v.k.fact+'" data-plan="'+v.k.plan+'" onclick="showChartPoint(this.dataset.day,+this.dataset.lit,+this.dataset.plan)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();this.click()}"><title>'+v.day+' · '+fmt(v.k.fact)+' л</title></circle>').join('');
  const anchor=last?'M'+x(last.day)+' '+y(last.k.fact):'';
  const work=[];
  for(let i=1;i<=monthEnd;i++) {
    const d=month+'-'+String(i).padStart(2,'0');
    if(calendarFraction(s.workCalendar,d)>0) work.push(d);
  }
  const frozen=(s.forecastHistory||[]).find(h=>h.month===month && h.workWeights)?.workWeights;
  const scheduled=frozen||Object.fromEntries(work.map(d=>[d,calendarFraction(s.workCalendar,d)]));
  const totalDays=Object.values(scheduled).reduce((n,v)=>n+v,0);
  let elapsed=0;
  const goalPath=Object.entries(scheduled).sort(([a],[b])=>a.localeCompare(b)).map(([day,w])=>{elapsed+=w;return 'L'+x(day)+' '+y(goalLit*elapsed/totalDays);}).join(' ');
  const header='<div class="stocktop"><h3>Динамика KPI</h3><select aria-label="Месяц графика" onchange="s.chartMonth=this.value;save();render()">'+months.map(m=>'<option '+(m===month?'selected':'')+'>'+m+'</option>').join('')+'</select></div><div class="stockchips">'+['BEER','Flash','CSD','Lipton'].map(c=>'<button class="'+(cat===c?'selected':'')+'" onclick="s.chartCat=\''+c+'\';save();render()">'+c+'</button>').join('')+'</div>';
  const axis='<g fill="currentColor" font-size="10"><text x="2" y="20">л</text><text x="2" y="38">'+fmt(max)+'</text><text x="31" y="166">01</text><text x="293" y="166">'+monthEnd+'</text></g>';
  const chart = last ? '<svg viewBox="0 0 330 174" role="group" aria-label="Факт и прогноз '+cat+'" style="width:100%">'+axis+
    path('M34 '+y(0)+'H302','#94a3b8','1 4')+
    (goalLit!==null && work.length ? path('M34 '+y(0)+' '+goalPath,'#ae7918','2 4') : '')+
    (p && p.days>0?path(anchor+' L302 '+y(Math.max(p.afterPending,p.plan*p.goal/100)),'#bf672c','4 3'):'')+path(line,'#29886e')+(p?.next!=null && proj.tomorrow.startsWith(month)?path(anchor+' L'+x(proj.tomorrow)+' '+y(p.next*p.plan/100),'#9376ce','2 3'):'')+
    (p?.monthLit!=null?path(anchor+' L302 '+y(p.monthLit),'#4385c0','7 4'):'')+observed+'</svg>'+
    '<small>Зелёный — факт · золотой — первоначальная цель по рабочим дням · оранжевый — текущая траектория к цели · фиолетовый — вывоз · синий — закрытие месяца</small><p id="chartPoint" role="status">Нажмите на дату на графике</p>':'<p>Нет снимков KPI за этот месяц.</p>';
  return '<section id="kpiCharts">'+header+chart+'<details><summary>Ежедневные продажи и заявки</summary>'+dailySalesChart(month,cat,points,p)+'</details></section>';
}

function dailySalesChart(month,cat,points,p) {
  const reports=monthlyOrders(s,month);
  const snapshots=(s.forecastHistory||[]).filter(x=>x.month===month && validDate(x.day));
  const plans=new Map();
  for(const snap of snapshots) {
    const row=snap.rows.find(r=>r.cat===cat);
    if(!row || !(snap.dayFraction??calendarFraction(s.workCalendar,snap.day))) continue;
    if(!plans.has(snap.day)) plans.set(snap.day,{opening:row,latest:row,reason:snap.reason});
    Object.assign(plans.get(snap.day),{latest:row,reason:snap.reason});
  }
  const dates=[...new Set([...plans.keys(),...points.map(v=>v.day),...Object.keys(reports).filter(d=>d.startsWith(month))])].sort();
  if (!dates.length) return '<p>Нет датированных данных.</p>';
  const data=dates.map(day=>{
    const i=points.findIndex(v=>v.day===day);
    return {day,from:i>0?points[i-1].day:null,actual:i>0?points[i].k.fact-points[i-1].k.fact:null,orders:reports[day]?salesVolume(reports[day],cat):null};
  });
  const initial=snapshots.find(h=>h.workWeights);
  const original=initial?.rows.find(r=>r.cat===cat);
  const totalWeight=Object.values(initial?.workWeights||{}).reduce((sum,w)=>sum+w,0);
  const originalRate=original && totalWeight>0?original.target/totalWeight:null;
  const values=[0,originalRate,...[...plans.values()].map(d=>d.opening.need),p?.rate,...data.flatMap(r=>[r.actual,r.orders])].filter(Number.isFinite);
  const min=Math.min(...values),max=Math.max(min+1,...values),y=v=>125-(v-min)/(max-min)*105;
  const lastDay=new Date(+month.slice(0,4),+month.slice(5,7),0).getDate(),step=290/lastDay;
  const hitAreas=data.map(d=>'<rect tabindex="0" role="button" aria-label="Расчёт за '+d.day+'" x="'+(22+(Number(d.day.slice(8))-1)*step)+'" width="'+step+'" height="130" fill="transparent" data-day="'+d.day+'" onclick="openDailyPlan(this.dataset.day)" onkeydown="if(event.key===\'Enter\'){this.click()}"/>').join('');
  const bars=data.map(d=>[d.actual,d.orders].map((value,j)=>value===null?'':'<rect x="'+(22+(+d.day.slice(8)-1)*step+j*step/2)+'" y="'+Math.min(y(0),y(value))+'" width="'+(step/2-0.7)+'" height="'+Math.abs(y(0)-y(value))+'" fill="'+(j?'#578cc7':'#29886e')+'"><title>'+d.day+' · '+(j?'заявки':'изменение с '+d.from)+' '+fmt(value)+' л</title></rect>').join('')).join('');
  const line=(v,color)=>v==null?'':'<path stroke="'+color+'" stroke-dasharray="5 3" d="M20 '+y(v)+'H318"/>';
  let previousDay=null;
  const steps=[...plans].sort(([a],[b])=>a.localeCompare(b)).map(([day,d])=>{
    if(!Number.isFinite(d.opening.need)){previousDay=null;return '';}
    const x=22+(Number(day.slice(8))-1)*step, yy=y(d.opening.need);
    const path=(previousDay && monoDay(previousDay,1)===day?'V'+yy:'M'+x+' '+yy)+'H'+(x+step);
    previousDay=day; return path;
  }).join(' ');
  return '<svg viewBox="0 0 330 148" role="img" aria-label="Прирост KPI, заявки и дневной темп" style="width:100%"><path stroke="#94a3b8" d="M20 '+y(0)+'H318"/>'+bars+line(originalRate,'#596777')+line(p?.rate,'#8c6bc4')+'<path fill="none" stroke="#be8220" stroke-width="2.5" d="'+steps+'"/>'+hitAreas+'<g fill="currentColor" font-size="10"><text x="3" y="13">л</text><text x="18" y="143">01</text><text x="306" y="143">'+lastDay+'</text></g></svg>'+
    '<small>Зелёный — прирост между снимками · синий — заявки · серый — первоначальный план · фиолетовый — темп факта · золотой — необходимый темп</small>'+
    (p?'<p>Средний темп '+forecastLit(p.rate)+' · необходимый '+forecastLit(p.need)+' за рабочий день.</p>':'')+
    '<details><summary>Данные по датам</summary>'+data.map(r=>'<details id="plan-'+r.day+'"><summary>'+r.day+'</summary><p>'+(r.actual===null?'нет прироста':signedChange(r.actual,'л')+' с '+r.from)+' · заявки '+(r.orders===null?'нет отчёта':forecastLit(r.orders))+'</p>'+planDayDetails(plans.get(r.day),r.from && monoDay(r.from,1)===r.day?r.actual:null)+'</details>').join('')+'</details>';
}

function openDailyPlan(day) {
  const el=$('plan-'+day);if(!el)return;
  for(let node=el;node;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  el.scrollIntoView?.({block:'nearest'});
}

function planDayDetails(entry,actual) {
  if(!entry) return '<small>Снимка плана за этот день нет.</small>';
  const {opening,latest,reason}=entry;
  return '<p>Первый снимок дня · '+forecastLit(opening.need)+' · факт '+forecastLit(opening.fact)+
    ' · ожидалось '+forecastLit(opening.pending)+'<br>Прирост факта за день '+forecastLit(actual)+' · отклонение факта от плана '+(Number.isFinite(actual)&&Number.isFinite(opening.need)?signedChange(actual-opening.need,'л'):'—')+'<br>Заявки '+forecastLit(latest.todayLit)+
    ' · отклонение заявок от плана '+(opening.need===null?'—':latest.hasToday?signedChange(latest.todayLit-opening.need,'л'):'нет отчёта')+
    '<br>Остаток '+forecastLit(latest.left)+' · рабочих дней '+fmt(latest.days)+
    ' · новый темп '+forecastLit(latest.need)+' · '+esc(reason)+'</p>';
}

function showChartPoint(day,lit,plan) {
  $('chartPoint').textContent=day+' · '+forecastLit(lit)+' · '+(plan>0?forecastPct(100*lit/plan):'нет плана');
}
