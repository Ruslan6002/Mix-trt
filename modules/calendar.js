// Five-day calendar published at https://www.gov.kz/article/33969?lang=ru
const kzDaysOff2026 = new Set(('01-01 01-02 01-07 03-08 03-09 03-21 03-22 03-23 03-24 03-25 ' +
  '05-01 05-07 05-09 05-11 05-27 07-06 10-25 10-26 12-16').split(' '));
function calendarFraction(calendar, date, kind = 'orders') {
  const override = calendar?.[kind]?.[date];
  if (override && Number.isFinite(override.fraction)) return override.fraction;
  if (date.startsWith('2026-') && kzDaysOff2026.has(date.slice(5))) return 0;
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
  return weekday > 0 && weekday < 6 ? 1 : 0;
}
function shipmentDay(calendar, order, delay) {
  let date = monoDay(order, delay);
  // Delays are calendar days. Dispatch exceptions are independently configured.
  while (calendar?.dispatch?.[date]?.fraction === 0) date = monoDay(date,1);
  return date;
}
