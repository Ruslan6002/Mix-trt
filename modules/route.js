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
  return linkedOutlet(r)?.storageKey || outletAddressKey(r.name,r.address);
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
  showRoutePoint(day,key);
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
  const keys = [key,anchor,routeKey(r),routeNoteKey(r)];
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
