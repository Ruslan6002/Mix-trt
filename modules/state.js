function readUI() {
  try {
    return JSON.parse(sessionStorage.getItem("mix-ui") || "{}") || {};
  } catch {
    return {};
  }
}

function save() {
  projectionCache=null;
  healthCache=null;
  chartCache=null;
  if (storageProblem) {
    alert(storageProblem);
    return false;
  }
  try {
    if (localStorage.getItem("mix-v1") !== persistedRaw) {
      alert(
        "Данные изменились в другой вкладке. Обновите страницу перед сохранением, чтобы не перезаписать новую версию данных.",
      );
      return false;
    }
    const raw = JSON.stringify(s);
    if(raw===persistedRaw)return true;
    localStorage.setItem("mix-v1", raw);
    persistedRaw = raw;
    queueCheckpoint();
    return true;
  } catch {
    alert(
      "Не удалось сохранить данные: хранилище заполнено или недоступно. Экспортируйте резервную копию.",
    );
    return false;
  }
}

function validateMix(v) {
  const object = (x) =>
    x !== null && typeof x === "object" && !Array.isArray(x);
  const fail = () => {
    throw Error("Некорректная резервная копия MIX");
  };
  if (v?.workCalendar && Object.entries(v.workCalendar).some(([kind,entries])=>!['orders','dispatch'].includes(kind)||!object(entries)||Object.entries(entries).some(([day,val])=>!validDate(day)||!object(val)||!Number.isFinite(val.fraction)||val.fraction<0||val.fraction>1))) fail();
  if (
    !object(v) ||
    !Array.isArray(v.kpi) ||
    !Array.isArray(v.clients) ||
    !Array.isArray(v.tasks)
  )
    fail();
  if (
    v.kpi.length !== 4 ||
    !v.kpi.every(
      (k) =>
        object(k) &&
        typeof k.name === "string" &&
        Number.isFinite(k.fact) &&
        k.fact >= 0 &&
        Number.isFinite(k.plan) &&
        k.plan >= 0,
    )
  )
    fail();
  for (let key of ["clients", "stock", "sales"])
    if (
      v[key] !== undefined &&
      (!Array.isArray(v[key]) ||
        !v[key].every(
          (r) =>
            object(r) && typeof r.a === "string" && typeof r.b === "string",
        ))
    )
      fail();
  for(const [k,max] of Object.entries({visitLimit:240,fitThreshold:100,receiptHour:23,reconciliationTolerance:Number.MAX_SAFE_INTEGER})) if(v[k]!==undefined && (!Number.isFinite(v[k])||v[k]<0||v[k]>max)) fail();
  if(v.reportAgeLimits && (!object(v.reportAgeLimits)||Object.values(v.reportAgeLimits).some(n=>!Number.isInteger(n)||n<0||n>365)))fail();
  if(v.warningLog && (!object(v.warningLog)||Object.values(v.warningLog).some(w=>!object(w)||typeof w.open!=="boolean")))fail();
  for(const r of Object.values(v.monolit||{})){if(r?.accounted && (!object(r.accounted)||Object.entries(r.accounted).some(([k,a])=>!kpiCategory(k)||!object(a)||!Number.isFinite(a.lit)||a.lit<0||typeof a.evidence!=="string")))fail();if(r?.versions && (!Array.isArray(r.versions)||r.versions.some(x=>!object(x)||!Number.isFinite(x.total))))fail();}
  if(v.routeOutlets && (!object(v.routeOutlets)||Object.values(v.routeOutlets).some(c=>!object(c)||typeof c.localId!=="string"||typeof c.storageKey!=="string"||!Array.isArray(c.addressAliases)))) fail();
  if(v.clients.some(c=>(c.localId!==undefined&&typeof c.localId!=="string")||(c.storageKey!==undefined&&typeof c.storageKey!=="string")||(c.addressAliases!==undefined&&(!Array.isArray(c.addressAliases)||!c.addressAliases.every(a=>typeof a==="string")))))fail();
  if(v.priceBook!==undefined&&(!object(v.priceBook)||!Array.isArray(v.priceBook.rows)||!v.priceBook.rows.every(r=>object(r)&&typeof r.name==="string"&&Number.isFinite(r.price)&&r.price>=0&&(r.pack===null||Number.isInteger(r.pack)&&r.pack>0))))fail();
  if (!v.tasks.every((t) => object(t) && typeof t.name === "string")) fail();
  if (
    v.pay !== undefined &&
    (!object(v.pay) ||
      Object.values(v.pay).some((n) => !Number.isFinite(Number(n))))
  )
    fail();
  const route = (r) => object(r) && typeof r.name === "string";
  for (let key of ["routes", "weekRoute"])
    if (
      v[key] !== undefined &&
      (!object(v[key]) ||
        !Object.values(v[key]).every(
          (a) =>
            Array.isArray(a) &&
            a.every(
              (r) => (key === "weekRoute" && typeof r === "string") || route(r),
            ),
        ))
    )
      fail();
  if (v.routeNoteIds !== undefined && (!object(v.routeNoteIds) || Object.values(v.routeNoteIds).some(x=>typeof x!=="string"))) fail();
  if (v.showRouteTimer !== undefined && typeof v.showRouteTimer!=="boolean") fail();
  for (let key of ["routeNotes", "fitEquipment", "stockFilters", "detailPrefs"])
    if (v[key] !== undefined && !object(v[key])) fail();
  if (
    v.routeNotes &&
    Object.values(v.routeNotes).some((x) => typeof x !== "string")
  )
    fail();
  if (v.fitEquipment && Object.values(v.fitEquipment).some((x) => !object(x)))
    fail();
  for (let key of ["detail", "detailPrevious"])
    if (v[key] != null) {
      let d = v[key];
      if (
        !object(d) ||
        !Array.isArray(d.kpi) ||
        !Array.isArray(d.shops) ||
        !Array.isArray(d.fit) ||
        !object(d.visits)
      )
        fail();
      if (
        !d.kpi.every(
          (k) =>
            object(k) &&
            typeof k.name === "string" &&
            Number.isFinite(k.fact) &&
            Number.isFinite(k.plan),
        )
      )
        fail();
      if (
        !d.shops.every(
          (t) =>
            object(t) && typeof t.name === "string" && Array.isArray(t.missing),
        )
      )
        fail();
      if (!d.fit.every((t) => object(t) && typeof t.name === "string")) fail();
    }
  for (let key of ["stockReport", "stockPrevious"])
    if (
      v[key] != null &&
      (!object(v[key]) ||
        !Array.isArray(v[key].rows) ||
        !v[key].rows.every(
          (r) =>
            object(r) &&
            typeof r.name === "string" &&
            Number.isFinite(r.qty) &&
            Number.isFinite(r.pack) &&
            r.pack > 0,
        ))
    )
      fail();
  if (v.forecastDate && !validDate(v.forecastDate)) fail();
  if (v.routeDay !== undefined && !validDate(v.routeDay)) fail();
  if (v.routes && Object.keys(v.routes).some((d) => !validDate(d))) fail();
  if (
    v.weekRoute &&
    Object.keys(v.weekRoute).some((d) => !/[0-6]/.test(d) || d.length !== 1)
  )
    fail();
  for (let key of ["detail", "detailPrevious"])
    if (v[key]) {
      let d = v[key];
      if (d.period != null && !/^(0[1-9]|1[0-2])\.\d{4}$/.test(d.period))
        fail();
      for (let t of d.shops)
        for (let field of ["sku", "known"])
          if (
            t[field] !== undefined &&
            (!Array.isArray(t[field]) ||
              !t[field].every((n) => typeof n === "string"))
          )
            fail();
      for (let t of d.fit) {
        if (
          t.criteria !== undefined &&
          (!Array.isArray(t.criteria) ||
            !t.criteria.every((n) => n === null || Number.isFinite(n)))
        )
          fail();
        if (
          t.criterionHeaders !== undefined &&
          (!Array.isArray(t.criterionHeaders) ||
            !t.criterionHeaders.every(
              (n) => n == null || typeof n === "string",
            ))
        )
          fail();
      }
    }
  if (
    v.monolit !== undefined &&
    (!object(v.monolit) ||
      !Object.values(v.monolit).every(
        (r) =>
          object(r) &&
          validDate(r.date) &&
          Number.isFinite(r.total) &&
          Array.isArray(r.rows) &&
          r.rows.every(
            (x) =>
              object(x) && typeof x.cat === "string" && Number.isFinite(x.lit),
          ),
      ))
  )
    fail();
  if(v.stockThresholds && (!object(v.stockThresholds)||Object.values(v.stockThresholds).some(n=>!Number.isSafeInteger(n)||n<0)))fail();
  if(v.debtPromises && (!object(v.debtPromises)||Object.values(v.debtPromises).some(d=>!validDate(d))))fail();
  if(v.morningPlans && (!object(v.morningPlans)||Object.entries(v.morningPlans).some(([day,p])=>
    !validDate(day)||!object(p)||!object(p.missing)||!object(p.volumes)||Object.values(p.volumes).some(row=>!object(row)||Object.values(row).some(n=>!Number.isFinite(n)||n<0)))))fail();
  validatePilotState(v, fail);
  validateAuditState(v, fail);
  validateModernState(v, fail);
  return {
    ...structuredClone(initial),
    ...v,
    pay: { ...initial.pay, ...v.pay },
  };
}

function validatePilotState(v, fail) {
  const obj = (x) => x && typeof x === "object" && !Array.isArray(x),
    strings = (a) => Array.isArray(a) && a.every((x) => typeof x === "string");
  const report = (r) => {
    if (
      !obj(r) ||
      !Array.isArray(r.kpi) ||
      !Array.isArray(r.shops) ||
      !Array.isArray(r.fit) ||
      !obj(r.visits)
    )
      fail();
    if (
      !r.kpi.every(
        (k) =>
          obj(k) &&
          typeof k.name === "string" &&
          Number.isFinite(k.fact) &&
          Number.isFinite(k.plan),
      )
    )
      fail();
    if (r.skuCatalog && !strings(r.skuCatalog)) fail();
  };
  if (v.detailHistory !== undefined) {
    if (!Array.isArray(v.detailHistory)) fail();
    v.detailHistory.forEach(report);
  }
  if (
    v.stockHistory !== undefined &&
    (!Array.isArray(v.stockHistory) ||
      !v.stockHistory.every(
        (r) =>
          obj(r) &&
          Array.isArray(r.rows) &&
          r.rows.every(
            (x) =>
              obj(x) &&
              typeof x.name === "string" &&
              Number.isFinite(x.qty) &&
              Number.isFinite(x.pack) &&
              x.pack > 0,
          ),
      ))
  )
    fail();
  if (
    v.fitLinks !== undefined &&
    (!obj(v.fitLinks) ||
      Object.values(v.fitLinks).some(
        (id) => typeof id !== "string" && typeof id !== "number",
      ))
  )
    fail();
  if (v.fitChecks !== undefined) {
    if (!obj(v.fitChecks)) fail();
    for (const [key, checks] of Object.entries(v.fitChecks)) {
      let pair;
      try {
        pair = JSON.parse(key);
      } catch {
        fail();
      }
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        !validDate(pair[1]) ||
        !obj(checks) ||
        Object.values(checks).some((x) => x !== "yes" && x !== "no")
      )
        fail();
    }
  }
  const visit = (a) => {
    if (
      !obj(a) ||
      !validDate(a.day) ||
      typeof a.key !== "string" ||
      !Number.isInteger(a.i) ||
      a.i < 0
    )
      fail();
  };
  if (v.activeVisit != null) visit(v.activeVisit);
  if (v.visitHistory !== undefined) {
    if (!Array.isArray(v.visitHistory)) fail();
    v.visitHistory.forEach(visit);
  }
  if (v.uiState !== undefined && !obj(v.uiState)) fail();
  for (const key of ["stockFilters", "detailPrefs"])
    if (v[key]) {
      for (const [field, value] of Object.entries(v[key])) {
        if (
          ["limit", "goal", "days"].includes(field) &&
          (!Number.isFinite(value) || value <= 0)
        )
          fail();
      }
    }
  for (const r of Object.values(v.monolit || {}))
    if (
      !r.rows.every(
        (x) =>
          typeof x.name === "string" &&
          Number.isFinite(x.qty) &&
          Number.isFinite(x.money),
      )
    )
      fail();
}

function commitState(next) {
  const previous = s;

  if(next.clients!==previous.clients || next.routes!==previous.routes || next.weekRoute!==previous.weekRoute)next=routeIdentities(next);
  const reason=forecastChangeReason(previous,next);
  s = reason ? appendForecastSnapshot(next,reason) : next;
  if (save()) return true;
  s = previous;
  return false;
}

function localMonth(date = new Date()) {
  return date.toLocaleDateString("sv-SE").slice(0, 7);
}

function periodMonth(period) {
  return /^(0[1-9]|1[0-2])\.\d{4}$/.test(period || "")
    ? period.slice(3) + "-" + period.slice(0, 2)
    : null;
}

function monthSnapshot(month, state = s) {
  return {
    month,
    archivedAt: new Date().toISOString(),
    kpi: structuredClone(state.kpi),
    detail: structuredClone(state.detail || null),
    pay: structuredClone(state.pay),
    finance: structuredClone(state.finance?.[month] || null),
    sales: structuredClone(state.sales || []),
    forecastDate: state.forecastDate || "",
    monolit: Object.fromEntries(
      Object.entries(state.monolit || {}).filter(([day]) =>
        shipmentDay(state.workCalendar,day,state.forecastPrefs?.ship??1).startsWith(month),
      ),
    ),
    visits: (state.visitHistory || []).filter((x) => x.day.startsWith(month)),
    travels: (state.travelHistory || []).filter((x) => x.day.startsWith(month)),
  };
}

function rolloverMonth(now = new Date()) {
  if (storageProblem) return false;
  const current = localMonth(now),
    previous = s.activeMonth || periodMonth(s.detail?.period) || current;
  if (previous >= current) {
    if (!s.activeMonth) return commitState({ ...s, activeMonth: previous });
    return false;
  }
  const next = {
    ...s,
    activeMonth: current,
    monthArchives: { ...s.monthArchives, [previous]: monthSnapshot(previous) },
    kpi: structuredClone(initial.kpi),
    detail: null,
    detailPrevious: null,
    sales: [],
    forecastDate: "",
  };
  // Date-keyed visits, FIT checks, reports and routes are historical records, not counters.
  // Keep them; new dates start empty. An unfinished visit is preserved until explicitly ended.
  if (!next.activeVisit && next.travelStarted) {
    const td =
      next.travelDay ||
      new Date(next.travelStarted).toLocaleDateString("sv-SE");
    const midnight = new Date(monoDay(td, 1) + "T00:00:00").getTime();
    next.travelHistory = [...(next.travelHistory || [])];
    finishTravel(next, Math.min(now.getTime(), midnight));
  }
  if (!next.activeVisit && next.routeDay?.slice(0, 7) < current)
    delete next.routeDay;
  return commitState(next);
}

function validateAuditState(v, fail) {
  const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x),
    month = (x) => /^\d{4}-(0[1-9]|1[0-2])$/.test(x);
  if (v.activeMonth !== undefined && !month(v.activeMonth)) fail();
  if (
    v.pointCoords !== undefined &&
    (!obj(v.pointCoords) ||
      Object.values(v.pointCoords).some((x) => !validCoords(x)))
  )
    fail();
  if (
    v.stockExcluded !== undefined &&
    (!obj(v.stockExcluded) ||
      Object.values(v.stockExcluded).some(
        (x) =>
          !obj(x) || typeof x.name !== "string" || typeof x.reason !== "string",
      ))
  )
    fail();
  if (
    v.travelStarted !== undefined &&
    (!Number.isFinite(v.travelStarted) || v.travelStarted <= 0)
  )
    fail();
  if (v.travelDay !== undefined && !validDate(v.travelDay)) fail();
  if (
    v.travelHistory !== undefined &&
    (!Array.isArray(v.travelHistory) ||
      v.travelHistory.some(
        (x) =>
          !obj(x) || !validDate(x.day) || !Number.isFinite(x.ms) || x.ms < 0,
      ))
  )
    fail();
  if (
    v.workDays !== undefined &&
    (!obj(v.workDays) ||
      Object.entries(v.workDays).some(
        ([d, x]) =>
          !validDate(d) ||
          !obj(x) ||
          !Number.isFinite(x.startedAt) ||
          (x.endedAt !== undefined &&
            (!Number.isFinite(x.endedAt) || x.endedAt < x.startedAt)),
      ))
  )
    fail();
  for (const x of [v.activeVisit, ...(v.visitHistory || [])])
    if (x?.startedAt !== undefined && !Number.isFinite(Date.parse(x.startedAt)))
      fail();
  if (v.monthArchives !== undefined) {
    if (!obj(v.monthArchives)) fail();
    for (const [m, a] of Object.entries(v.monthArchives)) {
      if (
        !month(m) ||
        !obj(a) ||
        !Array.isArray(a.kpi) ||
        a.kpi.some(
          (k) =>
            !obj(k) ||
            typeof k.name !== "string" ||
            !Number.isFinite(k.fact) ||
            !Number.isFinite(k.plan),
        )
      )
        fail();
      if (a.detail) validateMix({ ...initial, detail: a.detail });
      if (a.visits !== undefined && !Array.isArray(a.visits)) fail();
      if (a.travels !== undefined && !Array.isArray(a.travels)) fail();
    }
  }
  if (v.diotChecks !== undefined) {
    if (!obj(v.diotChecks)) fail();
    for (const [id, x] of Object.entries(v.diotChecks)) {
      let pair;
      try {
        pair = JSON.parse(id);
      } catch {
        fail();
      }
      if (
        !Array.isArray(pair) ||
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        !validDate(pair[1]) ||
        !obj(x)
      )
        fail();
      for (const field of ["posm", "taps", "labels"])
        if (x[field] !== undefined && !["yes", "no"].includes(x[field])) fail();
      if (
        x.sold !== undefined &&
        (!obj(x.sold) ||
          typeof x.sold.sku !== "string" ||
          typeof x.sold.name !== "string" ||
          !Number.isFinite(Date.parse(x.sold.at)))
      )
        fail();
    }
  }
  if (
    v.categorySku !== undefined &&
    (!obj(v.categorySku) ||
      Object.values(v.categorySku).some((x) => typeof x !== "string"))
  )
    fail();
  if (
    v.monoIncluded !== undefined &&
    (!obj(v.monoIncluded) ||
      Object.entries(v.monoIncluded).some(
        ([day, x]) => !validDate(day) || typeof x !== "boolean",
      ))
  )
    fail();
  if (
    v.monthGoals !== undefined &&
    (!obj(v.monthGoals) ||
      Object.values(v.monthGoals).some(
        (x) => !Number.isFinite(x) || x < 0 || x > 300,
      ))
  )
    fail();
}

function validateModernState(v, fail) {
  if (v.referenceMatrix !== undefined) {
    const directory=v.referenceMatrix;
    if (!directory || typeof directory.name !== "string" || !Array.isArray(directory.entries) || directory.entries.length>20000 ||
        !directory.entries.every(entry=>entry && ["matrix","group","sku","requirement"].every(k=>typeof entry[k]==="string" && entry[k].length<=500))) fail();
  }
  if(v.kpiSnapshots!==undefined){if(!v.kpiSnapshots||typeof v.kpiSnapshots!=="object"||Array.isArray(v.kpiSnapshots))fail();for(const [month,rows]of Object.entries(v.kpiSnapshots)){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!rows||typeof rows!=="object")fail();for(const [day,ks]of Object.entries(rows)){if(!validDate(day)||!day.startsWith(month)||!Array.isArray(ks)||ks.some(k=>!k||typeof k.name!=="string"||!Number.isFinite(k.fact)||!Number.isFinite(k.plan)))fail();}}}

  const obj = (x) => x && typeof x === "object" && !Array.isArray(x),
    arr = (key) => {
      if (v[key] !== undefined && !Array.isArray(v[key])) fail();
    },
    map = (key) => {
      if (v[key] !== undefined && !obj(v[key])) fail();
    };
  for (const key of [
    "reportMonths",
    "finance",
    "bonusRules",
    "shipmentStatus",
    "notificationPrefs",
    "clientProfiles",
    "forecastPrefs",
  ])
    map(key);
  for (const key of ["distributionSkus", "forecastHistory"]) arr(key);
  if (v.distributionSkus?.some((x) => typeof x !== "string" || x.length > 120))
    fail();
  for (const [m, e] of Object.entries(v.reportMonths || {})) {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ||
      !obj(e) ||
      !Array.isArray(e.versions) ||
      !Array.isArray(e.receipts)
    )
      fail();
    for (const x of [...e.versions, ...e.receipts])
      if (
        !obj(x) ||
        !Number.isFinite(Date.parse(x.at)) ||
        typeof x.dataHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(x.dataHash)
      )
        fail();
  }
  for (const [m, p] of Object.entries(v.finance || {})) {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ||
      !obj(p) ||
      !["Начисляется", "Ожидается выплата", "Выплачена"].includes(p.status)
    )
      fail();
    for (const k of [
      "base",
      "bonus",
      "ho",
      "km",
      "norm",
      "price",
      "amort",
      "extra",
      "deductions",
      "actual",
    ])
      if (p[k] != null && (!Number.isFinite(p[k]) || p[k] < 0)) fail();
    if (p.paidAt && !validDate(p.paidAt)) fail();
    if(p.status === "Выплачена" && (p.actual == null || !validDate(p.paidAt))) fail();
  }
  for (const x of Object.values(v.shipmentStatus || {}))
    if (
      !["unknown", "notIncluded", "shippedNotIncluded", "cancelled"].includes(x)
    )
      fail();
  for (const x of Object.values(v.notificationPrefs || {}))
    if (typeof x !== "boolean") fail();
  for (const x of Object.values(v.forecastPrefs || {}))
    if (!Number.isInteger(x) || x < 0 || x > 7) fail();
  for (const x of v.forecastHistory || [])
    if (
      !obj(x) ||
      !Number.isFinite(Date.parse(x.at)) ||
      !validDate(x.targetDate) ||
      !Array.isArray(x.rows) ||
      x.rows.some(
        (r) =>
          !obj(r) ||
          !["fact", "likely", "conservative", "optimistic"].every((k) =>
            Number.isFinite(r[k]) || (['pace-1','pace-2'].includes(x.algorithm) && k!=='fact' && r[k]===null),
          ),
      )
    )
      fail();
  for (const x of Object.values(v.clientProfiles || {}))
    if (!obj(x) || typeof x.promise !== "string") fail();
  for (const x of Object.values(v.bonusRules || {})) {
    if (!obj(x)) fail();
    for (const k of ["base", "cap"])
      if (x[k] != null && (!Number.isFinite(x[k]) || x[k] < 0)) fail();
    if (x.confirmed !== undefined && typeof x.confirmed !== "boolean") fail();
  }
}

function closeMonthUI() {
  const rows=Object.entries(s.monthArchives||{}).filter(([month])=>month<s.activeMonth).sort().reverse();
  return '<section><details><summary>Закрытие месяца</summary>'+ (rows.map(([month,archive])=>{
    const ready=finalMonthDetail(month,archive.detail);
    return '<p>'+esc(month)+' · '+(archive.closedAt?'Закрыт':ready?'Получена итоговая детализация':'Ожидается итоговая детализация')+
      (ready&&!archive.closedAt?'<button data-month="'+esc(month)+'" onclick="archiveCurrentMonth(this.dataset.month)">Подтвердить закрытие</button>':'')+'</p>';
  }).join('')||'Нет предыдущих месяцев')+'</details></section>';
}

function finalMonthDetail(month,detail) {
  return !!detail && periodMonth(detail.period)===month && detail.dataAsOf===monoDay(month+'-01',new Date(+month.slice(0,4),+month.slice(5),0).getDate()-1);
}

function archiveCurrentMonth(month) {
  const archive=s.monthArchives?.[month];
  if(!archive || month>=s.activeMonth || archive.closedAt || !finalMonthDetail(month,archive.detail) || !confirm('Закрыть '+month+' по итоговой детализации?'))return;
  if(commitState({...s,monthArchives:{...s.monthArchives,[month]:{...archive,closedAt:new Date().toISOString()}}}))render();
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  try {
    return monoDay(value) === value;
  } catch {
    return false;
  }
}

function contentSame(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function monthArchiveUI() {
  const months = Object.keys(s.monthArchives || {})
    .sort()
    .reverse();
  return (
    "<section><details><summary>Архив месяцев · " +
    months.length +
    "</summary>" +
    months
      .map((m) => {
        const a = s.monthArchives[m];
        return (
          "<details><summary>" +
          esc(m) +
          "</summary>" +
          a.kpi
            .map(
              (k) =>
                "<p>" +
                esc(k.name) +
                ": " +
                fmt(k.fact) +
                " / " +
                fmt(k.plan) +
                " л</p>",
            )
            .join("") +
          "<p>Отчётов Monolit: " + Object.keys(a.monolit || {}).length + "</p>" +
          (a.detail
            ? "<details><summary>Детализация " +
              esc(a.detail.period) +
              "</summary><p>Матриц: " +
              a.detail.shops.length +
              " · FIT: " +
              a.detail.fit.length +
              "</p>" +
              a.detail.fit
                .map(
                  (t) =>
                    "<p>" +
                    esc(t.name) +
                    " · Beer " +
                    routeFitValue(t.beer) +
                    " · NonAlco " +
                    routeFitValue(t.non) +
                    "</p>",
                )
                .join("") +
              "</details>"
            : "") +
          "</details>"
        );
      })
      .join("") +
    "</details></section>"
  );
}
