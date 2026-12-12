// Five-day calendar published at https://www.gov.kz/article/33969?lang=ru
const kzDaysOff2026 = new Set(('01-01 01-02 01-07 03-08 03-09 03-21 03-22 03-23 03-24 03-25 ' +
  '05-01 05-07 05-09 05-11 05-27 07-06 10-25 10-26 12-16').split(' '));
// 2027 statutory dates and ordinary five-day transfers. Special transfers can be overridden.
const kzDaysOff2027 = new Set(('01-01 01-02 01-04 01-07 03-08 03-15 03-21 03-22 03-23 03-24 ' +
  '05-01 05-03 05-07 05-09 05-10 07-06 10-25 12-16').split(' '));
function calendarFraction(calendar, date, kind = 'orders') {
  const override = calendar?.[kind]?.[date];
  if (override && Number.isFinite(override.fraction)) return override.fraction;
  if (date.startsWith('2026-') && kzDaysOff2026.has(date.slice(5))) return 0;
  if(date.startsWith('2027-') && kzDaysOff2027.has(date.slice(5)))return 0;
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
  return weekday > 0 && weekday < 6 ? 1 : 0;
}
function shipmentDay(calendar, order, delay) {
  let date = monoDay(order, delay);
  // Delays are calendar days. Dispatch exceptions are independently configured.
  while (calendar?.dispatch?.[date]?.fraction === 0) date = monoDay(date,1);
  return date;
}

function calendarUI() {
  const today = new Date().toLocaleDateString('sv-SE');
  return '<details><summary>Рабочий календарь</summary><p>Заявки: пятидневка, праздники и переносы Казахстана за 2026 год, базовый календарь за 2027 год. Для других лет используется пятидневка. Отгрузка: календарная задержка с отдельными исключениями.</p>' +
    '<label>Дата<input type="date" id="workDate" value="'+today+'"></label><label>Календарь<select id="workKind"><option value="orders">Заявки</option><option value="dispatch">Отгрузки</option></select></label>' +
    '<label>День<select id="workType">'+['По умолчанию','Рабочий','Выходной','Праздник','Перенесённый рабочий','Внеплановый рабочий','Отпуск','Сокращённый'].map(t=>'<option>'+t+'</option>').join('')+'</select></label>' +
    '<label>Доля сокращённого дня<input type="number" id="workPart" min="0.01" max="1" step="0.01" value="0.5"></label><button onclick="editCalendar()">Сохранить день</button>' +
    ['orders','dispatch'].flatMap(kind=>Object.entries(s.workCalendar?.[kind]||{}).sort().map(([d,v])=>'<p>'+esc(d)+' · '+(kind==='orders'?'заявки':'отгрузки')+' · '+esc(v.type)+' · '+fmt(v.fraction)+'</p>')).join('')+'</details>';
}

function editCalendar() {
  const day=$('workDate').value, kind=$('workKind').value, type=$('workType').value;
  const fraction=type==='Сокращённый'?Number($('workPart').value):Number(!['Выходной','Праздник','Отпуск'].includes(type));
  if (!validDate(day)||!['orders','dispatch'].includes(kind)||!Number.isFinite(fraction)||fraction<0||fraction>1||(type==='Сокращённый'&&fraction===0)) return alert('Проверьте дату и долю дня');
  const exceptions={...s.workCalendar?.[kind]};
  if(type==='По умолчанию') delete exceptions[day]; else exceptions[day]={type,fraction};
  if(commitState({...s,workCalendar:{...s.workCalendar,[kind]:exceptions}})) render();
}

function previousMonth(month = localMonth()) {
  return monoDay(month + "-01", -1).slice(0, 7);
}

function scheduleMonthCheck() {
  if (monthTimer !== null) clearTimeout(monthTimer);
  if (document.hidden) {
    monthTimer = null;
    return;
  }
  const now = new Date(),
    next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  monthTimer = setTimeout(
    () => {
      rolloverMonth(); refreshForecastDay(); render();
      scheduleMonthCheck();
    },
    Math.max(1000, next - now + 1000),
  );
}
