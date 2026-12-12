
function analyticsData(from, to) {
  const visits = (s.visitHistory || []).filter(
      (v) => !v.voided && v.day >= from && v.day <= to,
    ),
    travels = (s.travelHistory || []).filter(
      (v) => v.day >= from && v.day <= to,
    ),
    tasks = s.tasks.filter(
      (t) =>
        t.done &&
        t.completedAt &&
        t.completedAt.slice(0, 10) >= from &&
        t.completedAt.slice(0, 10) <= to,
    ),
    activityMinutes = (visits.reduce((sum,v)=>sum+Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt)),0)+travels.reduce((sum,t)=>sum+t.ms,0))/60000;
  return {
    from,
    to,
    visits: visits.length,
    productive: visits.filter((v) => v.orderConfirmed).length,
    closed: visits.filter((v) => v.status === "Закрыто").length,
    noOrder: visits.filter((v) => v.status === "Без заказа").length,
    avgVisit: visits.length
      ? visits.reduce(
          (a, v) => a + Date.parse(v.endedAt) - Date.parse(v.startedAt),
          0,
        ) /
        visits.length /
        60000
      : null,
    avgTravel: travels.length
      ? travels.reduce((a, v) => a + v.ms, 0) / travels.length / 60000
      : null,
    workMinutes: activityMinutes,
    tasks: tasks.length,
    distribution: tasks.filter((t) => t.kind === "distribution").length,
  };
}

function analyticsText(a) {
  return (
    a.from +
    " — " +
    a.to +
    "\nВизиты: " +
    a.visits +
    "; подтверждённые результативные: " +
    a.productive +
    "; закрыто: " +
    a.closed +
    "; без заказа: " +
    a.noOrder +
    "\nСредний визит: " +
    (a.avgVisit === null ? "нет данных" : fmt(a.avgVisit) + " мин") +
    "; переезд: " +
    (a.avgTravel === null ? "нет данных" : fmt(a.avgTravel) + " мин") +
    "\nВ точках и дороге: " +
    fmt(a.workMinutes) +
    " мин; задачи: " +
    a.tasks +
    "; дистрибуция: " +
    a.distribution
  );
}

function analyticsUI() {
  const today = new Date().toLocaleDateString("sv-SE"),
    week = monoDay(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7)),
    month = today.slice(0, 7) + "-01";
  const a = analyticsData(week, today),
    p = analyticsData(monoDay(week, -7), monoDay(week, -1)),
    m = analyticsData(month, today),
    prev = previousMonth();
  const reports = [
    ...(s.detailHistory || []),
    ...Object.values(s.monthArchives || {}).map((a) => a.detail),
    s.detail,
  ]
    .filter(Boolean)
    .sort((a, b) => a.importedAt.localeCompare(b.importedAt));
  return (
    '<section><details><summary>Аналитика эффективности</summary><h3>Текущая неделя</h3><p class="prewrap">' +
    esc(analyticsText(a)) +
    "</p><p>Предыдущая неделя: " +
    p.visits +
    " визитов · изменение " +
    (a.visits - p.visits) +
    '</p><h3>Текущий месяц</h3><p class="prewrap">' +
    esc(analyticsText(m)) +
    "</p><p>Предыдущий месяц: " +
    analyticsData(prev + "-01", monoDay(month, -1)).visits +
    " визитов</p><details><summary>Динамика продаж и FIT по детализациям</summary>" +
    reports
      .slice(-20)
      .map(
        (r) =>
          "<p>" +
          esc(r.period) +
          " · " +
          esc(r.dataAsOf || r.importedAt) +
          "<br>" +
          r.kpi.map((k) => esc(k.name) + " " + fmt(k.fact) + " л").join(" · ") +
          "<br>FIT Beer: " +
          (fitSummary(r,null).beer.count ? fmt(fitSummary(r,null).beer.mean)+"%" : "нет данных") +
          "</p>",
      )
      .join("") +
    '</details><h3>Итог дня</h3><p class="prewrap">' +
    esc(analyticsText(analyticsData(today, today))) +
    "</p><p>На следующий рабочий день: " +
    s.tasks.filter(
      (t) =>
        !t.done &&
        (t.priority === "Срочный" || (t.due && t.due <= monoDay(today, 1))),
    ).length +
    " срочных/просроченных задач. Приоритет KPI: " +
    forecastModel()
      .rows.filter((r) => r.left > 0)
      .sort((a, b) => (b.perDay || 0) - (a.perDay || 0))
      .map((r) => esc(r.cat))
      .join(", ") +
    "</p><details><summary>Точки, требующие внимания</summary>" +
    s.clients
      .filter(
        (c) =>
          s.tasks.some(
            (t) => !t.done && t.shop === routeKey({ name: c.a, address: c.b }),
          ) || resolveShop({ name: c.a, address: c.b }).t?.missing?.length,
      )
      .map((c) => "<p>" + esc(c.a) + " · " + esc(c.b) + "</p>")
      .join("") +
    '</details><button onclick="exportAnalytics()">Экспорт недельного отчёта</button></details></section>'
  );
}

function downloadText(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportAnalytics() {
  const today = new Date().toLocaleDateString("sv-SE"),
    week = monoDay(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  downloadText(
    "mix-week-" + today + ".txt",
    analyticsText(analyticsData(week, today)),
  );
}
