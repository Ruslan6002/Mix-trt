function linkedOutlet(r) {
  if(indexedClients!==s.clients || indexedRoutes!==s.routeOutlets || !currentOutletIndex) {
    const standalone=Object.values(s.routeOutlets||{});
    currentOutletIndex=outletIndex(s.clients);
    const routes=outletIndex(standalone);
    for(const field of ["local","external","alias"]) for(const [key,value] of routes[field]) if(!currentOutletIndex[field].has(key))currentOutletIndex[field].set(key,value);
    indexedRoutes=s.routeOutlets;
    indexedClients=s.clients;
  }
  const idx=currentOutletIndex, id=String(r.kpiId||r.id||'');
  return idx.local.get(r.localId) || (id && idx.external.has(id)?idx.external.get(id):
    idx.alias.get(outletAddressKey(r.name??r.a,r.address??r.b)));
}

function routeKey(r) {
  const outlet=linkedOutlet(r);
  return outlet?'local:'+outlet.localId:outletAddressKey(r.name,r.address);
}

function routeRows(day) {
  if (s.routes?.[day]) return s.routes[day];
  return (s.weekRoute?.[new Date(day + "T12:00:00").getDay()] || []).map((x) =>
    typeof x === "string" ? { name: x } : { ...x },
  );
}

function routeSearch(q) {
  const rows = routeRows(routeDate()),
    v = q.toLowerCase().trim();
  return (
    s.clients
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          !rows.some(
            (x) =>
              routeKey(x) === routeKey({ name: r.a, address: r.b }) ||
              (!x.address &&
                x.name === r.a &&
                s.clients.filter((y) => y.a === r.a).length === 1),
          ) && (r.a + " " + r.b).toLowerCase().includes(v),
      )
      .map(
        ({ r, i }) =>
          '<div class="task"><b>' +
          esc(r.a) +
          "</b><br><small>" +
          esc(r.b) +
          '</small><br><button onclick="routeAdd(' +
          i +
          ')">Добавить</button></div>',
      )
      .join("") || "<small>Нет доступных точек.</small>"
  );
}

function routeChange(row, remove, weekly) {
  if (remove && visitCurrent()?.key === routeKey(row))
    return alert("Завершите визит перед удалением точки из маршрута");
  let day = routeDate(),
    dow = new Date(day + "T12:00:00").getDay(),
    key = routeKey(row),
    change = (arr) => {
      let a = arr.map((x) => (typeof x === "string" ? { name: x } : x));
      let match = (x) => routeKey(x) === key;
      return remove
        ? a.filter((x) => !match(x))
        : a.some(match)
          ? a
          : [...a, { name: row.name, address: row.address || "",localId:row.localId }];
    };
  s.routes ??= {};
  if (weekly) {
    s.weekRoute ??= {};
    s.weekRoute[dow] = change(s.weekRoute[dow] || []);
    if (
      s.routes[day] &&
      day >= new Date().toLocaleDateString("sv-SE") &&
      !s.closedDays?.[day] &&
      !s.routes[day].some(donePoint)
    )
      s.routes[day] = change(s.routes[day]);
    for (const date of Object.keys(s.routes)) {
      if (
        date > day &&
        date >= new Date().toLocaleDateString("sv-SE") &&
        new Date(date + "T12:00:00").getDay() === dow &&
        !s.closedDays?.[date] &&
        !s.routes[date].some((r) => r.status && r.status !== "Не посещено")
      )
        s.routes[date] = change(s.routes[date]);
    }
  } else {
    s.routes[day] = change(routeRows(day));
  }
  save();
  render();
}

function startPointVisit(i) {
  const day = routeDate(), rows = routeRows(day), row = rows[i], active = visitCurrent();
  if (!row) return;
  const key = routeKey(row);
  if (day !== new Date().toLocaleDateString("sv-SE") || pointFinished(row,day) ||
      (active?.day === day && active.key === key)) return showRoutePoint(day,key);
  if (active) {
    visitConflict = {day,key,activeId:active.id};
    routePoint = null;
    render();
    document.getElementById("visitConflict")?.scrollIntoView?.({block:"nearest"});
    return;
  }
  const next = {...s, travelHistory:[...(s.travelHistory || [])]};
  addActiveVisit(next,day,i,row,Date.now());
  if (!commitState(next)) return;
  activeVisit = s.activeVisit;
  showRoutePoint(day,activeVisit.key);
}

function finishPointVisit(startTravel = true) {
  const active = visitCurrent();
  if (!active) return;
  const next = {...s};
  recordVisit(next,active,Math.max(Date.now(),Date.parse(active.startedAt)),startTravel);
  if (!commitState(next)) return;
  activeVisit = null;
  closeRoutePoint();
}

function routeCards() {
  const day = routeDate(), query = routeQuery.trim().toLocaleLowerCase("ru");
  return routeRows(day).map((r,i)=>({r,i,priority:s.routeSort==="potential"?priorityForOutlet(r,getReportFit(r),datedOutletSales(s,reportFitId(r))):null})).sort(routeComparator).map(({r,i})=>{
    const address = pointAddress(r), fit = getReportFit(r,day.slice(0,7)), note = routeGetNote(r);
    const id = fit.id || r.id || pointClient(r)?.id || "";
    if (!pointMatchesFilter(fit,note) || ![r.name,address,id].join(" ").toLocaleLowerCase("ru").includes(query)) return "";
    const gps = s.pointCoords?.[routeKey(r)];
    return '<article class="sales-route-row compact-route-row" data-route-index="'+i+'" data-row="'+i+'"><div class="sales-route-head"><button class="route-open-point route-open" onclick="startPointVisit('+i+')"><strong>'+esc(r.name)+'</strong><small>'+esc(address || "Адрес не указан")+'</small></button>'+
      (id?'<small class="route-id">ID '+esc(id)+'</small>':'')+'</div>'+pointFitUI(fit)+noteEditorUI(r,i,note)+
      (s.nearby?'<small data-distance="'+i+'">'+esc(distanceLabel(distanceTo(r),validCoords(gps)))+'</small>':'')+'</article>';
  }).join("") || '<p class="route-empty">Нет точек по выбранным условиям.</p>';
}

function routeRefresh() {
  if (!flushInlineNote()) return;
  const el = $("routeCards");
  if (el) el.innerHTML = routeCards();
}

function routeUI() {
  const day = routeDate(), rows = routeRows(day);
  if (routePoint?.day === day) {
    const i = rows.findIndex(r=>routeKey(r)===routePoint.key);
    if (i >= 0) return pointCardUI(rows[i],i);
  }
  return '<section class="sales-route-controls"><div class="rttop"><h2>Маршрут</h2><small>'+rows.length+' ТТ</small></div><div class="rttop"><small>'+routeDateLabel(day)+'</small><button onclick="chooseRouteDay(new Date().toLocaleDateString(\'sv-SE\'))">Сегодня</button></div>'+
    '<div id="routeDays">'+routeDateOptions(day)+'</div><div class="route-search"><input id="routeQuery" type="search" aria-label="Поиск по маршруту" placeholder="Название, адрес или ID" value="'+esc(routeQuery)+'" oninput="routeQuery=this.value;routeRefresh()">'+
    '<select id="routeFilter" aria-label="Фильтр точек" onchange="routeFilter=this.value;routeRefresh()">'+Object.entries(routeFilterLabels).map(([val,label])=>'<option value="'+val+'"'+(routeFilter===val?' selected':'')+'>'+label+'</option>').join("")+'</select></div>'+
    '<details><summary>Настройки маршрута</summary><label>Дата<input type="date" value="'+day+'" onchange="chooseRouteDay(this.value)"></label>'+
    '<label>Порядок точек<select onchange="setRouteSort(this.value)">'+[["default","Как в маршруте"],["name","По названию"],["distance","По расстоянию"],["potential","По потенциалу"]].map(([val,label])=>'<option value="'+val+'"'+((s.nearby?"distance":s.routeSort || "default")===val?' selected':'')+'>'+label+'</option>').join("")+'</select></label>'+
    '<label>Порог ухудшения FIT, п.п.<input type="number" min="0.1" max="100" step="0.1" value="'+(s.fitThreshold||5)+'" onchange="if(+this.value>0 && +this.value<=100 && commitState({...s,fitThreshold:+this.value}))render()"></label><small id="geoStatus"></small><label><input id="routeShowTimer" type="checkbox" onchange="if(commitState({...s,showRouteTimer:this.checked}))render()"'+(s.showRouteTimer?' checked':'')+'> Показывать таймер</label>'+
    routePicker()+'</details></section>'+visitConflictUI()+currentRouteActivity()+'<div id="routeCards">'+routeCards()+'</div>'+dayStatsUI(day);
}

function routeGetNote(r) {
  const key = noteKey(r), anchor = noteAnchor(r), notes = s.routeNotes || {};
  const keys = [key,anchor,routeKey(r),reportFitId(r)?"shop:"+reportFitId(r):null,routeNoteKey(r)].filter(Boolean);
  const linked = s.routeNoteIds?.[anchor];
  if (linked && !(linked.startsWith("shop:") && key.startsWith("shop:") && linked!==key)) keys.push(linked);
  for (const candidate of keys) if (Object.hasOwn(notes,candidate)) return notes[candidate];
  // Older versions saved some notes under an implicitly matched report ID.
  // Recover that link only from a unique, exact name *and* address, including
  // archived reports when the current month has no detail yet.
  const address = addressKey(pointAddress(r));
  if (address && Object.keys(notes).some(k=>k.startsWith("shop:"))) {
    const ids = new Set();
    for (const detail of [s.detail,s.detailPrevious,...Object.values(s.monthArchives||{}).map(a=>a.detail)]) {
      for (const t of [...(detail?.fit||[]),...(detail?.shops||[])]) {
        if (t.id && routeNorm(t.name)===routeNorm(r.name) && addressKey(shopAddress(t))===address) ids.add(normalizeId(t.id));
      }
    }
    if (ids.size===1) return notes["shop:"+[...ids][0]] || "";
  }
  return "";
}

function writePointNote(r,value) {
  const anchor = noteAnchor(r), existing = noteKey(r);
  const key = existing===anchor && !Object.hasOwn(s.routeNotes||{},anchor) ? "local:"+(linkedOutlet(r)?.localId||crypto.randomUUID()) : existing;
  return commitState({...s,routeNoteIds:{...s.routeNoteIds,[anchor]:key},routeNotes:{...s.routeNotes,[key]:value.trim()}});
}

function routeComparator(a, b) {
  if(s.routeSort==="potential" && !s.nearby)return (b.priority?.rank??-1)-(a.priority?.rank??-1)||a.i-b.i;
  if (!s.nearby && s.routeSort !== "name") return a.i - b.i;
  if (s.nearby) {
    const da = distanceTo(a.r),
      db = distanceTo(b.r);
    return da === db ? a.i - b.i : da < db ? -1 : 1;
  }
  return (
    a.r.name.localeCompare(b.r.name, "ru", {
      numeric: true,
      sensitivity: "base",
    }) || a.i - b.i
  );
}

function dayStats(day, now = Date.now()) {
  const visits = (s.visitHistory || []).filter(
      (x) => x.day === day && !x.voided,
    ),
    travel = (s.travelHistory || []).filter((x) => x.day === day);
  const ms = (x) =>
    Math.max(
      0,
      (Date.parse(x.endedAt) || now) - (Date.parse(x.startedAt) || now),
    );
  const visitTotal = visits.reduce((a, x) => a + ms(x), 0),
    travelTotal = travel.reduce((a, x) => a + x.ms, 0);
  const work = s.workDays?.[day];
  return {
    visits: visits.length,
    travels: travel.length,
    visitTotal,
    travelTotal,
    visitAvg: visits.length ? visitTotal / visits.length : 0,
    travelAvg: travel.length ? travelTotal / travel.length : 0,
    workTotal: work
      ? Math.max(
          0,
          Math.min(
            work.endedAt || now,
            new Date(monoDay(day, 1) + "T00:00:00").getTime(),
          ) - work.startedAt,
        )
      : 0,
    visitOver: visits.reduce((a, x) => a + Math.max(0, ms(x) - 13 * 60000), 0),
    travelOver: travel.reduce((a, x) => a + Math.max(0, x.ms - 5 * 60000), 0),
  };
}

function timerState(now = Date.now()) {
  const a = visitCurrent(),
    start = a ? Date.parse(a.startedAt) : s.travelStarted;
  const sec = start ? Math.max(0, Math.floor((now - start) / 1000)) : 0;
  return {
    active: !!start,
    sec,
    visit: !!a,
    color:
      sec > (a ? 780 : 300)
        ? "#ff929b"
        : a && sec >= 600
          ? "#f4c36b"
          : "#66d5ac",
  };
}

function visitTasks(r) {
  return s.tasks
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => !t.done && t.shop === routeKey(r))
    .map(
      ({ t, i }) =>
        '<div class="task"><b>' +
        esc(t.name) +
        "</b><small> " +
        esc(t.due || "") +
        '</small><button onclick="toggle(' +
        i +
        ')">Выполнено</button></div>',
    )
    .join("");
}

function routeDate() {
  return s.routeDay || new Date().toLocaleDateString("sv-SE");
}

function routeScope() {
  return $("routeScope")?.value === "week";
}

function routePicker() {
  return (
    '<details id="routeEditor"><summary>Добавить или удалить ТТ</summary><label>Область изменения</label><select id="routeScope"><option value="day">Только выбранная дата</option><option value="week">Каждую неделю в этот день</option></select><h3>Уже в маршруте</h3>' +
    (routeRows(routeDate())
      .map(
        (r, i) =>
          '<div class="task"><b>' +
          esc(r.name) +
          "</b><br><small>" +
          esc(r.address || "") +
          '</small><br><button class="rtsecondary" onclick="routeRemove(' +
          i +
          ')">Удалить</button></div>',
      )
      .join("") || "<small>Маршрут пуст.</small>") +
    '<h3>Добавить из клиентской базы</h3><input type="search" placeholder="Название или адрес" oninput="$(\'routeSearchResults\').innerHTML=routeSearch(this.value)"><div id="routeSearchResults">' +
    routeSearch("") +
    "</div></details>"
  );
}

function routeAdd(i) {
  let r = s.clients[i];
  if (r) routeChange({ name: r.a, address: r.b, localId:r.localId }, false, routeScope());
}

function routeRemove(i) {
  let row = routeRows(routeDate())[i];
  if (!row) return;
  let weekly = confirm(
    "Удалить из постоянного маршрута этого дня недели? OK — постоянно, Отмена — выбрать разовое удаление.",
  );
  if (weekly || confirm("Удалить только на выбранную дату?"))
    routeChange(row, true, weekly);
}

function weekUI() {
  return (
    "<details><summary>Постоянный недельный маршрут</summary>" +
    [0, 1, 2, 3, 4, 5, 6]
      .map(
        (d) =>
          "<p>" +
          ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][d] +
          ": " +
          (s.weekRoute?.[d]?.length || 0) +
          " ТТ</p>",
      )
      .join("") +
    '<small>Повторяется каждый месяц. Для редактирования выберите дату нужного дня недели.</small></details>'
  );
}

function routeNorm(x, keep = false) {
  let t = String(x || "")
    .toLowerCase()
    .split("(")[0]
    .replace(/ё/g, "е")
    .replace(/[\x60"'«»]/g, "")
    .trim();
  if (!keep) t = t.replace(/^(магазин|маг)\.?\s+/, "");
  return t.replace(/cарлык/g, "сарлык").replace(/\s+/g, "");
}

function routeMatch(rows, name, address = "", id = "") {
  const linked =
    normalizeId(id) ||
    normalizeId(
      s.fitLinks?.[routeNorm(name, true) + "|" + routeNorm(address, true)],
    );
  if (linked) {
    const hits = rows.filter((t) => normalizeId(t.id) === linked);
    return hits.length === 1 ? hits[0] : null;
  }
  let candidates = rows.filter((t) => routeNorm(t.name) === routeNorm(name));
  if (address) {
    const hits = candidates.filter((t) => sameAddress(shopAddress(t), address));
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return null;
    // An address can resolve name formatting differences, but never an ambiguous address.
    const addressHits = rows.filter((t) =>
      sameAddress(shopAddress(t), address),
    );
    if (addressHits.length === 1) return addressHits[0];
    if (candidates.some((t) => shopAddress(t))) return null;
  }
  const exact = candidates.filter(
    (t) => routeNorm(t.name, true) === routeNorm(name, true),
  );
  if (exact.length === 1) return exact[0];
  return candidates.length === 1 ? candidates[0] : null;
}

function routeWeekDay(d) {
  let day = routeDate(),
    dow = new Date(day + "T12:00:00").getDay();
  s.routeDay = monoDay(day, d - (dow || 7));
  save();
  render();
}

function routeFitValue(v) {
  return typeof v === "number" && Number.isFinite(v)
    ? fmt(v * 100) + "%"
    : "Нет данных";
}

function routeShift(n) {
  if (visitCurrent()) return alert("Сначала завершите текущий визит");
  s.routeDay = monoDay(routeDate(), n);
  save();
  render();
}

function routeFitTile(label, v) {
  let valid = typeof v === "number" && Number.isFinite(v),
    p = valid ? v * 100 : 0;
  return (
    '<div class="rtfit"><small>' +
    label +
    "</small><strong>" +
    routeFitValue(v) +
    '</strong><div class="rttrack"><i style="width:' +
    Math.max(0, Math.min(100, p)) +
    "%;background:" +
    (p >= 100 ? "#66d5ac" : "#79aaff") +
    '"></i></div></div>'
  );
}

function visitCurrent() {
  return activeVisit && validDate(activeVisit.day) && typeof activeVisit.key === "string" ? activeVisit : null;
}

function pointFinished(row, day) {
  return donePoint(row) || (s.visitHistory || []).some(v =>
    !v.voided && v.day === day && v.key === routeKey(row));
}

function showRoutePoint(day, key) {
  routePoint = {day, key};
  visitConflict = null;
  if (routeDate() !== day && !commitState({...s, routeDay:day})) return;
  render();
}

function addActiveVisit(next, day, i, row, now) {
  Object.assign(next,routeIdentities(next));
  const ident=linkedOutlet(row)||next.routeOutlets?.[outletAddressKey(row.name,row.address)]||next.routeOutlets?.["external:"+row.id];
  finishTravel(next, now,ident?.localId);
  next.activeVisit = {
    id: crypto.randomUUID(), day, i, outletId:ident?.localId, key: ident?'local:'+ident.localId:routeKey(row), startedAt: new Date(now).toISOString()
  };
}

function visitStart(i) { startPointVisit(i); }

function recordVisit(next, active, end, startTravel) {
  const rows = routeRows(active.day), i = rows.findIndex(r=>routeKey(r) === active.key);
  next.visitHistory = [...(next.visitHistory || [])];
  if (!next.visitHistory.some(v=>v.id === active.id)) {
    next.visitHistory.push({...active, endedAt:new Date(end).toISOString(), status:"Посещено"});
  }
  // Freeze a date-specific route before future weekly edits can change it.
  next.routes = {...next.routes,[active.day]:rows.map(r=>({...r}))};
  if (i >= 0) next.routes[active.day][i].status = "Посещено";
  next.activeVisit = null;
  const remaining = rows.some(r=>routeKey(r) !== active.key && !pointFinished(r,active.day));
  if (startTravel && remaining) {
    next.travelFrom=active.outletId||null;
    next.travelStarted = end;
    next.travelDay = active.day;
  } else {
    delete next.travelStarted;
    delete next.travelDay;
  }
}

function visitEnd(value) {
  if (!value) return closeRoutePoint();
  finishPointVisit();
}

function closeRoutePoint() {
  routePoint = null;
  visitConflict = null;
  render();
}

function resumePointVisit() {
  const active = visitCurrent();
  if (active) showRoutePoint(active.day,active.key);
}

function resolveVisitConflict(choice) {
  const active = visitCurrent(), target = visitConflict;
  if (!active || !target || target.activeId !== active.id) return closeRoutePoint();
  if (choice === "continue") return resumePointVisit();
  const rows = routeRows(target.day), i = rows.findIndex(r=>routeKey(r)===target.key);
  if (i < 0 || target.day !== new Date().toLocaleDateString("sv-SE") || pointFinished(rows[i],target.day))
    return closeRoutePoint();
  if (choice === "edit") {
    const field = $("visitCorrection");
    field.hidden = false;
    $("visitCorrectEnd").focus();
    return;
  }
  const now = Date.now();
  const end = choice === "corrected" ? new Date($("visitCorrectEnd").value).getTime() : now;
  if (!Number.isFinite(end) || end < Date.parse(active.startedAt) || end > now)
    return alert("Окончание должно быть между началом визита и текущим временем.");
  const next = {...s,travelHistory:[...(s.travelHistory || [])]};
  recordVisit(next,active,end,end < now);
  addActiveVisit(next,target.day,i,rows[i],now);
  if (!commitState(next)) return;
  activeVisit = s.activeVisit;
  showRoutePoint(target.day,s.activeVisit?.key||target.key);
}

function stopRouteTracking() {
  if (visitCurrent()) return finishPointVisit(false);
  if (!s.travelStarted) return;
  const next = {...s,travelHistory:[...(s.travelHistory || [])]};
  finishTravel(next,Math.max(Date.now(),next.travelStarted));
  if (commitState(next)) render();
}

function visitConflictUI() {
  if (!visitConflict) return "";
  const active = visitCurrent();
  if (!active) return "";
  const now = new Date();
  const localValue = new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,19);
  return '<section role="dialog" aria-label="Другой визит" id="visitConflict"><h3>Открыт визит · '+esc(outletLabel(active.key))+'</h3>'+
    '<p>Перейти в точку «'+esc(outletLabel(visitConflict.key))+'»?</p>'+
    '<button data-choice="now" onclick="resolveVisitConflict(\'now\')">Завершить сейчас и перейти</button> '+
    '<button data-choice="edit" onclick="resolveVisitConflict(\'edit\')">Исправить время окончания</button> '+
    '<button data-choice="continue" onclick="resolveVisitConflict(\'continue\')">Продолжить предыдущий визит</button>'+
    '<div id="visitCorrection" hidden><label>Окончание предыдущего визита<input id="visitCorrectEnd" type="datetime-local" step="1" value="'+localValue+'"></label>'+
    '<button id="applyVisitEnd" onclick="resolveVisitConflict(\'corrected\')">Применить и перейти</button></div></section>';
}

function pointClient(r) {
  const linked=linkedOutlet(r); if(linked && s.clients.includes(linked))return linked;
  const same = s.clients.filter(c=>c.a.trim().toLowerCase() === r.name.trim().toLowerCase());
  const hits = r.address ? same.filter(c=>c.b === r.address || (addressKey(r.address) && addressKey(c.b) === addressKey(r.address))) : same;
  return hits.length === 1 ? hits[0] : null;
}

function pointAddress(r) { return r.address || pointClient(r)?.b || ""; }

function pointMatchesFilter(fit,note) {
  const both = [fit.beer,fit.non];
  switch (routeFilter) {
    case "significant": return both.some(v=>v.delta!==null && v.delta<=-(s.fitThreshold||5));
    case "note": return Boolean(note);
    case "missing": return both.some(v=>v.current === null);
    case "same": return both.every(v=>v.status === "same");
    case "up": case "down": return both.some(v=>v.status === routeFilter);
    default: return true;
  }
}

function routeNavLinks(r) {
  const gps = s.pointCoords?.[routeKey(r)], coords = validCoords(gps);
  const query = encodeURIComponent([r.name,pointAddress(r)].filter(Boolean).join(" "));
  const yandex = coords ? "rtext=~"+gps.join(",") : "text="+query;
  const gis = coords ? "https://2gis.kz/geo/"+gps[1]+","+gps[0] : "https://2gis.kz/search/"+query;
  return '<div class="route-map-links"><a rel="noopener" target="_blank" href="https://maps.apple.com/?'+(coords?'daddr='+gps.join(","):'q='+query)+'">Карты Apple</a> · <a rel="noopener" target="_blank" href="https://yandex.ru/maps/?'+yandex+'">Яндекс</a> · <a rel="noopener" target="_blank" href="'+gis+'">2ГИС</a></div>';
}

function noteEditorUI(r,i,note) {
  return '<p class="route-note-text"'+(note?'':' hidden')+'>'+esc(note)+'</p>'+
    '<button class="route-note-toggle" aria-expanded="false" onclick="toggleInlineNote(this)">'+(note?'Изменить заметку':'+ Заметка')+'</button>'+
    '<div class="route-note-editor" hidden><textarea class="route-note-input" aria-label="Постоянная заметка" rows="2" oninput="queueInlineNote(this)" onblur="flushInlineNote()">'+esc(note)+'</textarea>'+
    '<small class="note-save-state" role="status"></small><button class="route-note-delete" onclick="deleteInlineNote(this)"'+(note?'':' hidden')+'>Удалить заметку</button></div>';
}

function pointFitUI(fit) {
  return (fit.comparable===false?'<small>Матрица FIT изменилась</small>':'')+'<div class="route-fit-pair">'+reportFitMetricUI("FIT Beer",fit.beer)+reportFitMetricUI("FIT NonAlco",fit.non)+'</div>';
}

function routeDateLabel(d) {
  return esc(new Date(d+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long",weekday:"long"}));
}

function routeDateOptions(day) {
  const dow = new Date(day+"T12:00:00").getDay() || 7;
  return ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((name,i)=>{
    const date = monoDay(day,i+1-dow);
    return '<button data-day="'+date+'" aria-pressed="'+(day===date)+'" onclick="chooseRouteDay(this.dataset.day)">'+name+'</button>';
  }).join("");
}

function currentRouteActivity(card = false) {
  const active = visitCurrent(), travel = Boolean(s.travelStarted);
  if (!active && !travel) return "";
  return '<div class="route-activity">'+(active?'<small>Визит · '+esc(outletLabel(active.key))+'</small>':'<small>Переезд</small>')+
    (s.showRouteTimer?'<strong id="visitClock"></strong>':'')+
    (active?'<button class="visit-finish" onclick="finishPointVisit()">Завершить визит</button>':'')+
    (active && !card?'<button onclick="resumePointVisit()">К текущей точке</button>':'')+
    '<button class="visit-stop" onclick="stopRouteTracking()">Остановить учёт времени</button></div>';
}

function pointHistoryUI(r) {
  const history = (s.visitHistory || []).filter(v=>v.key===routeKey(r) && !v.voided);
  return '<details><summary>История визитов · '+history.length+'</summary>'+history.slice().reverse().map(v=>
    '<p>'+esc(v.day)+' · '+fmt(Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt))/60000)+' мин <button data-id="'+esc(v.id)+'" onclick="editVisit(this.dataset.id)">Исправить время</button><button data-id="'+esc(v.id)+'" onclick="reopenVisit(this.dataset.id)">Отменить завершение</button><button data-id="'+esc(v.id)+'" onclick="confirmVisitOrder(this.dataset.id)">'+(v.orderConfirmed?'Отменить подтверждение заказа':'Подтвердить заказ')+'</button></p>').join("")+'</details>';
}

function pointCardUI(r,i) {
  const key = routeKey(r), day = i === null ? new Date().toLocaleDateString("sv-SE") : routeDate();
  const active = visitCurrent(), c = pointClient(r), profile = s.clientProfiles?.[key] || {}, fit = getReportFit(r,day.slice(0,7));
  const note = routeGetNote(r), coords = s.pointCoords?.[key], monoId = c?.monolitId;
  const rowData = i===null?' data-client="'+clientEditIndex+'"':' data-row="'+i+'"';
  return '<section class="sales-client-card"'+rowData+'><button class="route-back" onclick="'+(i === null?'clientEditIndex=null;render()':'closeRoutePoint()')+'">← '+(i===null?'Клиенты':'Маршрут')+'</button><h2>'+esc(r.name)+'</h2><p>'+esc(pointAddress(r)||"Адрес не указан")+'</p>'+
    '<small>ID KPI · '+esc(fit.id || "Нет данных")+(monoId?' · ID Monolit '+esc(monoId):'')+'</small>'+
    (i!==null && active?.day === day && active.key === key?currentRouteActivity(true):'')+
    morningCard(r,fit,day)+pointFitUI(fit)+routeNavLinks(r)+
    '<details><summary>Заметки</summary>'+noteEditorUI(r,i,note)+'</details>'+
    (c?'<details><summary>Идентификаторы источников</summary><small>Локальный ID '+esc(c.localId||'—')+'</small><label>Название<input id="outletName" value="'+esc(c.a)+'"></label><label>Адрес<input id="outletAddress" value="'+esc(c.b)+'"></label><button data-id="'+esc(c.localId)+'" onclick="renameOutlet(this.dataset.id)">Сохранить название и адрес</button><label>ID KPI<input id="cardKpiId" value="'+esc(c.kpiId||'')+'"></label><label>ID Monolit<input id="cardMonoId" value="'+esc(c.monolitId||'')+'"></label><button data-key="'+esc(routeKey({name:c.a,address:c.b}))+'" onclick="saveClientIds(this.dataset.key)">Сохранить подтверждённые ID</button></details>':'')+
    (fit.id?outletSummaryUI(fit.id,fit,r)+clientQuantitiesUI(fit.id):'<small>Потенциал · недостаточно данных</small>')+
    (i!==null?'<details><summary>Координаты точки</summary><p>'+esc(validCoords(coords)?coords.join(", "):"Нет данных")+'</p><button onclick="capturePoint('+i+')">'+(coords?'Обновить GPS':'Сохранить текущее местоположение')+'</button></details>'+fitLinkControlUI(r,i):'')+
    (visitTasks(r)?'<details><summary>Задачи</summary>'+visitTasks(r)+'</details>':'')+
    '<details><summary>Обещания и фотографии</summary><label>Обещание клиенту<textarea id="cardPromise">'+esc(profile.promise || "")+'</textarea></label>'+
    '<button data-key="'+esc(key)+'" onclick="saveClientPromise(this.dataset.key)">Сохранить обещание</button><label>Фото полок<input type="file" accept="image/*" multiple data-key="'+esc(key)+'" onchange="saveShelfPhotos(this.dataset.key,this.files)"></label>'+
    '<button data-key="'+esc(key)+'" onclick="showShelfPhotos(this.dataset.key)">Показать фото</button><div id="shelfPhotos"></div></details>'+pointHistoryUI(r)+'</section>';
}

function routeSave() {
  if (visitCurrent()) return alert("Завершите визит перед заменой маршрута");
  let day = s.routeDay || new Date().toLocaleDateString("sv-SE");
  s.routes ??= {};
  let old = routeRows(day);
  s.routes[day] = $("routeNames")
    .value.split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((name) => old.find((r) => r.name === name) || { name });
  save();
  render();
}

function routeStatus(i, v) {
  const day = routeDate(),
    rows = structuredClone(routeRows(day));
  if (!rows[i]) return;
  const ended = (s.visitHistory || [])
    .filter((x) => x.day === day && x.key === routeKey(rows[i]) && !x.voided)
    .at(-1);
  if (v === "Не посещено" && ended) return reopenVisit(ended.id);
  rows[i].status = v;
  if (commitState({ ...s, routes: { ...s.routes, [day]: rows } })) render();
}

function routeNoteKey(r) {
  let name = String(r.name).trim().toLowerCase(),
    same = s.clients.filter((x) => String(x.a).trim().toLowerCase() === name);
  return name + "\u001f" + (same.length > 1 ? r.address || "" : "");
}

function noteAnchor(r) {
  const c = pointClient(r);
  return routeKey(c ? {name:c.a,address:c.b} : r);
}

function noteKey(r) {
  const anchor = noteAnchor(r), id = reportFitId(r);
  if(linkedOutlet(r))return anchor;
  return id ? "shop:"+id : s.routeNoteIds?.[anchor] || anchor;
}

function routeNote(i,value) {
  const row = routeRows(routeDate())[i];
  if (row && writePointNote(row,value)) render();
}

function editorRow(el) {
  const host = el.closest("[data-row],[data-client]");
  if (!host) return null;
  if (host.hasAttribute("data-client")) {
    const c = s.clients[Number(host.dataset.client)];
    return c ? {name:c.a,address:c.b} : null;
  }
  return routeRows(routeDate())[Number(host.dataset.row)];
}

function toggleInlineNote(button) {
  const host = button.parentElement, editor = host.querySelector(".route-note-editor");
  if (!editor.hidden && !flushInlineNote()) return;
  editor.hidden = !editor.hidden;
  button.setAttribute("aria-expanded",String(!editor.hidden));
  const input = editor.querySelector("textarea"), r = editorRow(button);
  if (r) input.value = routeGetNote(r);
  if (!editor.hidden) input.focus();
}

function refreshInlineNote(el,value) {
  const host = el.closest("[data-row],[data-client]");
  if (!host) return;
  const preview = host.querySelector(".route-note-text");
  preview.hidden = !value;
  preview.textContent = value;
  host.querySelector(".route-note-delete").hidden = !value;
  host.querySelector(".route-note-toggle").textContent = value ? "Изменить заметку" : "+ Заметка";
}

function queueInlineNote(el) {
  const row = editorRow(el);
  if (!row) return;
  if (pendingInlineNote && pendingInlineNote.el!==el && !flushInlineNote()) return;
  clearTimeout(inlineNoteTimer);
  pendingInlineNote = {el,row,value:el.value};
  const status = el.parentElement.querySelector(".note-save-state");
  status.textContent = el.value.trim() ? "Сохраняется…" : routeGetNote(row) ? "Для удаления нажмите «Удалить заметку»" : "";
  inlineNoteTimer = setTimeout(flushInlineNote,320);
}

function flushInlineNote() {
  clearTimeout(inlineNoteTimer);
  if (!pendingInlineNote) return true;
  const {el,row,value} = pendingInlineNote;
  const text = value.trim(), previous = routeGetNote(row), status = el.parentElement?.querySelector(".note-save-state");
  if (text && text!==previous && !writePointNote(row,text)) {
    if (status) status.textContent = "Изменение не сохранено";
    return false;
  }
  pendingInlineNote = null;
  if (text && status) status.textContent = "Сохранено";
  refreshInlineNote(el,text || previous);
  return true;
}

function deleteInlineNote(button) {
  const r = editorRow(button);
  if (!r || !confirm("Удалить постоянную заметку этой точки?")) return;
  if (!writePointNote(r,"")) return;
  clearTimeout(inlineNoteTimer);
  pendingInlineNote = null;
  const editor = button.parentElement;
  editor.querySelector("textarea").value = "";
  editor.querySelector(".note-save-state").textContent = "Заметка удалена";
  refreshInlineNote(button,"");
  if (routeFilter==="note" && !routePoint) routeRefresh();
}

function routeMigrateNotes() {
  if (s.routeNotesMigrated) return;
  s.routeNotes ??= {};
  for (let day of Object.keys(s.routes || {}).sort())
    for (let r of s.routes[day])
      if (r.note?.trim()) s.routeNotes[routeNoteKey(r)] = r.note.trim();
  s.routeNotesMigrated = true;
  save();
}

function homeRoute() {
  routePoint = null; visitConflict = null;
  delete s.routeDay;
  routeFilter = "all";
  routeQuery = "";
  save();
  go(10);
}

function persistVisit() {
  s.activeVisit = activeVisit ? structuredClone(activeVisit) : null;
  save();
  persistUI();
}

function setRouteSort(mode) {
  if (!["default", "name", "distance","potential"].includes(mode)) return;
  if (!commitState({ ...s, routeSort: mode, nearby: mode === "distance" }))
    return;
  geoBlocked = false;
  render();
}

function donePoint(r) {
  return ["Посещено", "Без заказа", "Закрыто"].includes(r.status);
}

function distanceTo(r) {
  const p = s.pointCoords?.[routeKey(r)];
  if (!validCoords(p) || !routeLocation) return Infinity;
  const rad = (x) => (x * Math.PI) / 180,
    a =
      Math.sin(rad(p[0] - routeLocation[0]) / 2) ** 2 +
      Math.cos(rad(p[0])) *
        Math.cos(rad(routeLocation[0])) *
        Math.sin(rad(p[1] - routeLocation[1]) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function validCoords(p) {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 90 &&
    Math.abs(p[1]) <= 180
  );
}

function distanceLabel(d, saved = false) {
  return Number.isFinite(d)
    ? d < 0.05
      ? "Рядом"
      : d < 1
        ? Math.floor(d * 1000) + " м"
        : d.toFixed(1) + " км"
    : saved
      ? "GPS сохранён"
      : "Нет GPS";
}

function stopRouteGeo() {
  geoGeneration++;
  if (geoWatch !== null) {
    navigator.geolocation?.clearWatch(geoWatch);
    geoWatch = null;
  }
  routeLocation = null;
}

function refreshRouteDistances() {
  const rows = routeRows(routeDate()),
    list = $("routeCards");
  if (!list) return;
  list.querySelectorAll("[data-distance]").forEach((el) => {
    const r = rows[+el.dataset.distance];
    if (r)
      el.textContent = distanceLabel(
        distanceTo(r),
        !!s.pointCoords?.[routeKey(r)],
      );
  });
  // Move existing nodes; never replace inputs, details, focus or scroll on GPS callbacks.
  if (document.activeElement && list.contains(document.activeElement)) return;
  const y = window.scrollY;
  Array.from(list.querySelectorAll(".compact-route-row"))
    .map((node) => ({
      node,
      i: +node.dataset.routeIndex,
      r: rows[+node.dataset.routeIndex],
    }))
    .filter((x) => x.r)
    .sort(routeComparator)
    .forEach((x) => list.appendChild(x.node));
  window.scrollTo(0, y);
}

function syncRouteGeo() {
  const el = $("geoStatus");
  if (document.hidden || tab !== 10 || routePoint || !s.nearby) {
    stopRouteGeo();
    return;
  }
  if (!navigator.geolocation) {
    if (el) el.textContent = "GPS недоступен";
    return;
  }
  if (geoBlocked) {
    if (el)
      el.textContent =
        "Нет доступа к GPS. Повторите выбор сортировки после разрешения доступа.";
    return;
  }
  if (el)
    el.textContent = routeLocation
      ? "GPS активен · расстояние по прямой"
      : "Получаю GPS…";
  if (geoWatch !== null) return;
  const token = ++geoGeneration;
  try {
    geoWatch = navigator.geolocation.watchPosition(
      (p) => {
        if (
          token !== geoGeneration ||
          document.hidden ||
          tab !== 10 ||
          !s.nearby
        )
          return;
        const next = [p.coords.latitude, p.coords.longitude];
        if (!validCoords(next)) return;
        if (
          routeLocation &&
          (Date.now() - lastGeoRefresh < 10000 ||
            Math.abs(next[0] - routeLocation[0]) +
              Math.abs(next[1] - routeLocation[1]) <
              0.0002)
        )
          return;
        routeLocation = next;
        lastGeoRefresh = Date.now();
        if ($("geoStatus"))
          $("geoStatus").textContent = "GPS активен · расстояние по прямой";
        refreshRouteDistances();
      },
      (e) => {
        if (token !== geoGeneration) return;
        if (e.code === 1) {
          geoBlocked = true;
          stopRouteGeo();
        }
        if ($("geoStatus"))
          $("geoStatus").textContent =
            e.code === 1
              ? "Нет доступа к GPS"
              : "Не удалось получить GPS. Ожидаю повторное обновление.";
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 },
    );
  } catch {
    geoWatch = null;
    geoBlocked = true;
    if (el) el.textContent = "GPS недоступен";
  }
}

function capturePoint(i) {
  const day = routeDate(),
    r = routeRows(day)[i];
  if (!r || document.hidden || tab !== 10) return;
  if (!s.nearby)
    return alert(
      "Для сохранения GPS включите сортировку по расстоянию в меню маршрута.",
    );
  if (!navigator.geolocation) return alert("GPS недоступен");
  if (!confirm("Вы сейчас у этой торговой точки?")) return;
  const key = routeKey(r);
  navigator.geolocation.getCurrentPosition(
    (p) => {
      if (document.hidden || tab !== 10 || !s.nearby) return;
      const coords = [p.coords.latitude, p.coords.longitude];
      if (!validCoords(coords)) return alert("Некорректные координаты GPS");
      if (
        commitState({ ...s, pointCoords: { ...s.pointCoords, [key]: coords } })
      )
        render();
    },
    () => alert("Не удалось получить GPS"),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 },
  );
}

function chooseRouteDay(day) {
  if (!validDate(day)) return;
  if (!flushInlineNote()) return;
  routePoint = null;
  visitConflict = null;
  if (commitState({ ...s, routeDay: day })) render();
}

function finishTravel(next, now, destination=null) {
  if (!next.travelStarted) return;
  const start = next.travelStarted,
    day = next.travelDay || new Date(start).toLocaleDateString("sv-SE");
  next.travelHistory ??= [];
  if (!next.travelHistory.some((x) => x.startedAt === start))
    next.travelHistory.push({
      day,
      fromOutlet:next.travelFrom||null,toOutlet:destination,
      startedAt: start,
      endedAt: now,
      ms: Math.max(0, now - start),
    });
  delete next.travelStarted;
  delete next.travelFrom;
  delete next.travelDay;
}

function routeWeekAnalytics(day){
 const end=day,start=monoDay(day,-6),prevStart=monoDay(day,-13),prevEnd=monoDay(day,-7);
 const calc=(a,b)=>{const visits=(s.visitHistory||[]).filter(v=>v.day>=a&&v.day<=b&&!v.voided),travel=(s.travelHistory||[]).filter(v=>v.day>=a&&v.day<=b),ms=visits.reduce((sum,v)=>sum+Math.max(0,Date.parse(v.endedAt)-Date.parse(v.startedAt)),0);return {count:visits.length,visited:visits.filter(v=>v.status==="Посещено").length,closed:visits.filter(v=>v.status==="Закрыто").length,no:visits.filter(v=>v.status==="Без заказа").length,avg:visits.length?ms/visits.length/60000:0,travel:travel.length?travel.reduce((sum,v)=>sum+v.ms,0)/travel.length/60000:0};};
 const x=calc(start,end),p=calc(prevStart,prevEnd);
 return '<details><summary>Аналитика за 7 дней</summary><small>'+start+' — '+end+'</small><p>Визиты: '+x.count+' (предыдущие 7 дней: '+p.count+')</p><p>Посещено: '+x.visited+' · Без заказа: '+x.no+' · Закрыто: '+x.closed+'</p><p>Средний визит: '+fmt(x.avg)+' мин (было '+fmt(p.avg)+')</p><p>Средний переезд: '+fmt(x.travel)+' мин (было '+fmt(p.travel)+')</p></details>';
}

function dayStatsUI(day) {
  const x = dayStats(day), minutes = ms => fmt(ms / 60000)+" мин";
  const log = [
    ...(s.visitHistory || []).filter(v=>v.day===day && !v.voided).map(v=>({from:Date.parse(v.startedAt),end:Date.parse(v.endedAt),name:outletLabel(v.key)})),
    ...(s.travelHistory || []).filter(v=>v.day===day).map(v=>({from:Number(v.startedAt),end:Number(v.endedAt),name:"Переезд"}))
  ].filter(v=>Number.isFinite(v.from) && Number.isFinite(v.end)).sort((a,b)=>a.from-b.from);
  const clock = t=>new Date(t).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
  return '<section><details><summary>Статистика маршрута</summary><p>Визиты · '+x.visits+' · '+minutes(x.visitTotal)+' всего · '+(x.visits?minutes(x.visitAvg):"—")+' в среднем</p><p>Переезды · '+x.travels+' · '+minutes(x.travelTotal)+' всего · '+(x.travels?minutes(x.travelAvg):"—")+' в среднем</p><details><summary>История за день</summary>'+
    (log.map(v=>'<p>'+esc(v.name)+' · '+clock(v.from)+'–'+clock(v.end)+' · '+minutes(v.end-v.from)+'</p>').join("") || '<p>Нет записей</p>')+'</details></details></section>';
}

function travelReminder() {
  const visit=visitCurrent(), start=visit?Date.parse(visit.startedAt):s.travelStarted;
  const key=visit?(visit.id||start):start, kind=visit?"visit":"travel";
  const overdue=!document.hidden&&start&&Date.now()-start>(visit?780000:300000)&&(visit?dismissedVisitReminder:dismissedTravelReminder)!==key;
  let banner=document.getElementById("travelReminder");
  if(banner&&(!overdue||banner.dataset.key!==kind+":"+key)){banner.remove();banner=null;}
  if(!overdue)return;
  if(!banner){
    banner=document.createElement("aside");
    banner.id="travelReminder";
    banner.dataset.key=kind+":"+key;
    banner.setAttribute("role","alert");
    banner.style.cssText="position:fixed;top:calc(env(safe-area-inset-top, 0px) + 8px);left:12px;right:12px;max-width:480px;margin:auto;z-index:9999;background:#792b32;color:white;padding:12px;border-radius:12px;box-shadow:0 4px 16px #0005";
    banner.innerHTML='<b>'+(visit?'Визит больше 13 минут':'Переезд больше 5 минут')+'</b><div id="travelReminderTime"></div><button type="button" style="margin-top:6px;color:#222;background:#fff">Понятно</button>';
    banner.querySelector("button").onclick=()=>{if(visit)dismissedVisitReminder=key;else dismissedTravelReminder=key;banner.remove();};
    document.body.appendChild(banner);
  }
  const seconds=Math.floor((Date.now()-start)/1000);
  banner.querySelector("#travelReminderTime").textContent=(visit?"В точке: ":"В пути: ")+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
}

function updateRouteClock() {
  const el = $("visitClock");
  if (!el || !s.showRouteTimer) return;
  const x = timerState();
  el.textContent = x.active ? Math.floor(x.sec / 60) + ":" + String(x.sec % 60).padStart(2,"0") : "";
}

function syncRouteClock() {
  if (routeClockInterval !== null) {
    clearInterval(routeClockInterval);
    routeClockInterval = null;
  }
  if (!document.hidden && s.showRouteTimer && $("visitClock") && (visitCurrent() || s.travelStarted)) {
    updateRouteClock();
    routeClockInterval = setInterval(updateRouteClock,1000);
  }
}

function editVisit(id) {
  const v = s.visitHistory?.find((v) => v.id === id);
  if (!v) return;
  const start = prompt(
    "Начало визита: ISO дата и время с часовым поясом",
    v.startedAt,
  );
  if (start === null) return;
  const end = prompt(
    "Окончание визита: ISO дата и время с часовым поясом",
    v.endedAt,
  );
  if (end === null) return;
  if (
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    Date.parse(end) < Date.parse(start)
  )
    return alert("Некорректное время");
  const a = new Date(start).toLocaleDateString("sv-SE"),
    b = new Date(end).toLocaleDateString("sv-SE");
  if (a !== v.day || b !== v.day)
    return alert(
      "Редактирование ограничено датой визита. Для смены даты отмените завершение.",
    );
  const next = structuredClone(s),
    x = next.visitHistory.find((x) => x.id === id);
  x.corrections = [
    ...(x.corrections || []),
    {
      at: new Date().toISOString(),
      startedAt: x.startedAt,
      endedAt: x.endedAt,
    },
  ];
  x.startedAt = new Date(start).toISOString();
  x.endedAt = new Date(end).toISOString();
  if (commitState(next)) render();
}

function reopenVisit(id) {
  const v = s.visitHistory?.find((v) => v.id === id);
  if (!v || v.voided) return;
  if (visitCurrent()?.key === v.key)
    return alert("Сначала завершите активный визит этой точки");
  if (
    !confirm(
      "Отменить завершение? Запись останется в истории корректировок. Таймер начнётся только при явном старте нового визита.",
    )
  )
    return;
  const next = structuredClone(s),
    x = next.visitHistory.find((x) => x.id === id);
  x.voided = true;
  x.corrections = [
    ...(x.corrections || []),
    { at: new Date().toISOString(), action: "reopen", status: x.status },
  ];
  next.routes ??= {};
  next.routes[v.day] ??= structuredClone(routeRows(v.day));
  const row = next.routes[v.day].find((r) => routeKey(r) === v.key);
  if (row) row.status = "Не посещено";
  routeReview = null;
  if (commitState(next)) render();
}

function confirmVisitOrder(id) {
  const next = structuredClone(s),
    v = next.visitHistory?.find((x) => x.id === id);
  if (!v) return;
  v.orderConfirmed = !v.orderConfirmed;
  if (commitState(next)) render();
}
