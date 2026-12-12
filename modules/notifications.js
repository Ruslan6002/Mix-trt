function notificationPrefs() {
  return {
    visit10: false,
    visit13: false,
    travel: false,
    tasks: true,
    detail: true,
    stock: true,
    month: false,
    ...s.notificationPrefs,
  };
}

function notices(now = Date.now()) {
  const p = notificationPrefs(),
    today = new Date(now).toLocaleDateString("sv-SE"),
    timer = timerState(now),
    items = [];
  if (p.visit10 && timer.visit && timer.sec >= 600)
    items.push("Визит длится более 10 минут");
  if (p.visit13 && timer.visit && timer.sec >= 780)
    items.push("Визит длится более 13 минут");
  if (
    p.travel &&
    timer.active &&
    !timer.visit &&
    timer.sec >= (s.travelLimit || 15) * 60
  )
    items.push("Длительный переезд");
  if (p.tasks && s.tasks.some((t) => !t.done && t.due && t.due <= today))
    items.push("Есть незавершённые задачи со сроком сегодня или раньше");

  if (p.month && +today.slice(8) >= 25)
    items.push("Приближается окончание месяца");
  return items;
}

function freshnessUI() {
  const rows=reportHealth(s);
  return '<details ontoggle="if(this.open && !this.lastElementChild.children.length)this.lastElementChild.innerHTML=freshnessControls()"><summary>Актуальность отчётов · '+rows.filter(r=>r.status==='Актуальный').length+' из '+rows.length+'</summary><div></div></details>';
}
function freshnessControls() {
  const rows=reportHealth(s);
  return (
    rows.map(r=>'<label>'+esc(r.name)+' · '+esc(r.status)+' · '+esc(r.date||'—')+' · импорт '+esc(r.receivedAt?.slice(0,10)||'—')+
    (['clients','price'].includes(r.key)?'<small>Дата исходного документа</small><input type="date" value="'+esc(r.date||'')+'" data-key="'+esc(r.key)+'" onchange="setSourceDate(this.dataset.key,this.value)">':'')+
    '<small>Допустимый возраст, дней</small><input type="number" min="0" max="365" value="'+fmt(r.max)+'" data-key="'+esc(r.key)+'" onchange="setReportLimit(this.dataset.key,this.value)"></label>').join('')+
    '<label>Ожидать утренние отчёты к часу<input type="number" min="0" max="23" value="'+(s.receiptHour??9)+'" onchange="if(this.value && +this.value>=0 && +this.value<=23 && commitState({...s,receiptHour:+this.value}))render()"></label>');
}

function setReportLimit(key,value) {
  const n=Number(value);
  if(!value||!Number.isInteger(n)||n<0||n>365||!reportHealth(s).some(r=>r.key===key))return;
  if(commitState({...s,reportAgeLimits:{...s.reportAgeLimits,[key]:n}}))render();
}

function updateNotices() {
  const el=$('noticeList'); if(!el)return;
  const now=new Date(),day=now.toLocaleDateString('sv-SE');
  const active=timeAnomalies(s,now.getTime());
  for(const r of reportHealth(s)) if(['Устаревший','Ошибка','Отсутствует'].includes(r.status))
    active.push({id:'report/'+r.key,category:r.name,subject:r.date||r.name,description:r.status,action:'Проверьте дату исходного отчёта и загрузите свежую версию',level:'Требует внимания'});
  for(const msg of notices()) active.push({id:'notice/'+msg,category:'Напоминание',subject:day,description:msg,action:'Откройте связанный раздел',level:'Информация'});
  const add=(id,category,description,action,level='Требует внимания')=>active.push({id,category,subject:day,description,action,level});
  if(s.lastImportIssue)add('import/error','Импорт',s.lastImportIssue,'Проверьте указанный документ и повторите импорт');
  if(s.updateReady)add('pwa/update','Обновление','Доступна новая версия','Откройте настройки iPhone и установите обновление','Информация');
  const overdue=(s.debtReport?.items||[]).filter(r=>r.overdue>0 && (!s.debtAgent || r.agent===s.debtAgent));
  if(overdue.length)add('debt/overdue','Задолженность','Просрочено '+fmt(overdue.reduce((n,r)=>n+r.overdue,0))+' ₸','Откройте выписку ДЗ');
  if(s.stockReport){
    const zero=effectiveStock().filter(r=>r.qty===0);
    if(zero.length)add('stock/zero','Склад','Нулевой остаток у '+zero.length+' SKU','Посмотрите отсутствующие позиции на складе');
  }
  const pair=fitReportPair(), before=reportFitIndex(pair.previous);
  let drops=0;
  for(const [id,row] of reportFitIndex(pair.current)){
    const old=before.get(id);
    if(!old || !row || (old.criterionHeaders && row.criterionHeaders && !contentSame(old.criterionHeaders,row.criterionHeaders)))continue;
    if(['beer','non'].some(k=>{const delta=fitMetric(old,row,k).delta;return delta!==null && delta<=-(s.fitThreshold||5)}))drops++;
  }
  if(drops)add('fit/drops','FIT','Существенное ухудшение у '+drops+' ТТ','В маршруте выберите фильтр существенного ухудшения FIT');
  const p=currentProjection(day);
  for(const x of p?.items||[])if(x.reconciliation && !x.reconciliation.within)
    active.push({id:'kpi/'+p.asOf+'/'+x.cat,category:'KPI / Monolit',subject:x.cat,description:'Расхождение '+forecastLit(x.reconciliation.difference),action:'Откройте сверку в разделе KPI',level:'Требует внимания'});
  if(storageProblem)active.unshift({id:'storage',category:'Хранилище',subject:day,description:storageProblem,action:'Откройте резервные копии',level:'Критическая ошибка'});
  const old=s.warningLog||{},next={...old},ids=new Set(active.map(w=>w.id));
  for(const w of active){const prev=old[w.id];next[w.id]={...w,first:prev?.open?prev.first:day,open:true};}
  for(const [id,w] of Object.entries(old))if(w.open&&!ids.has(id))next[id]={...w,open:false,resolved:day};
  if(!storageProblem && !contentSame(old,next))commitState({...s,warningLog:next});
  const severity=w=>({'Критическая ошибка':0,'Требует внимания':1,'Информация':2})[w.level]??3;
  const visible=Object.values(next).filter(w=>w.open).sort((a,b)=>severity(a)-severity(b)),resolved=Object.values(next).filter(w=>!w.open);
  const line=w=>'<p><b>'+esc(w.category)+' · '+esc(w.subject)+'</b><br>'+esc(w.description)+' · '+esc(w.first)+' · '+esc(w.level)+'<br>'+esc(w.action)+'</p>';
  el.innerHTML='<details><summary>Предупреждения · '+visible.length+'</summary>'+visible.map(line).join('')+
    (resolved.length?'<details><summary>Устранены · '+resolved.length+'</summary>'+resolved.map(w=>line(w)+'<small>'+esc(w.resolved)+'</small>').join('')+'</details>':'')+'</details>'+
    (visible[0]?'<small>'+esc(visible[0].category)+' · '+esc(visible[0].description)+'</small>':'');
}

function setSourceDate(key,date) {
  if(!validDate(date) || date>new Date().toLocaleDateString('sv-SE'))return;
  if(key==='clients' && s.clients.length && commitState({...s,clientSourceDate:date}))render();
  if(key==='price' && s.priceBook && commitState({...s,priceBook:{...s.priceBook,sourceDate:date}}))render();
}

function setNotice(k, v) {
  const valid = [
    "visit10",
    "visit13",
    "travel",
    "tasks",
    "detail",
    "stock",
    "day",
    "month",
    "salary",
  ];
  if (
    valid.includes(k) &&
    commitState({
      ...s,
      notificationPrefs: { ...notificationPrefs(), [k]: !!v },
    })
  )
    render();
}
