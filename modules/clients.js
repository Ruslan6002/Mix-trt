function clientOpen(i) {
  clientEditIndex = i;
  render();
  window.scrollTo(0, 0);
}

function clientSettings() {
  const c = s.clients[clientEditIndex];
  return pointCardUI({name:c.a,address:c.b,localId:c.localId,id:c.kpiId || c.id},null);
}

function clientRows(q) {
  return (
    s.clients
      .map((r, i) => ({ r, i }))
      .filter(({ r }) =>
        (r.a + " " + r.b).toLowerCase().includes(q.toLowerCase()),
      )
      .map(
        ({ r, i }) =>
          '<div class="task"><b>' +
          esc(r.a) +
          "</b><br>" +
          esc(r.b) +
          '<br><button onclick="clientOpen(' +
          i +
          ")\">Настройки точки</button> <button onclick=\"del('clients'," +
          i +
          ')">Удалить</button></div>',
      )
      .join("") || "Нет записей"
  );
}

function filterClients(q) {
  $("clientlist").innerHTML = clientRows(q);
}

function outletSummaryUI(id,fit,row) {
  const history=datedOutletSales(s,id),priority=priorityForOutlet(row,fit,history);
  const details=history.map(([day,row],i)=>{
    const prev=i && history[i-1][0].slice(0,7)===day.slice(0,7)?history[i-1]:null;
    const cats=Object.entries(row.totals);
    return '<p>'+day+' · '+(cats.length?cats.map(([k,v])=>esc(k)+' '+forecastLit(v)+
      (prev && Number.isFinite(prev[1].totals[k])?' ('+signedChange(v-prev[1].totals[k],'л')+' с '+esc(prev[0])+')':'')).join(' · '):'Нет подтверждённой единицы объёма')+
      (cats.length && !row.unknown?' · всего '+forecastLit(cats.reduce((n,[,v])=>n+v,0)):'')+
      (Object.keys(row.returns).length?' · возвраты / отрицательные строки '+Object.entries(row.returns).map(([k,v])=>esc(k)+' '+forecastLit(v)).join(', '):'')+
      (row.unknown?' · строк без пересчёта в литры '+row.unknown:'')+'</p>';
  });
  return '<details><summary>Потенциал · '+esc(priority.label)+'</summary>'+esc(priority.reasons.join(' · '))+(priority.overdue>0?'<p>Риск задолженности · просрочено '+fmt(priority.overdue)+' ₸</p>':'')+'</details>'+
    '<details><summary>История продаж по категориям</summary>'+details.reverse().join('')+'</details>';
}

function clientQuantitiesUI(id) {
  const reports = [
      s.detail,
      ...(s.detailHistory || []).slice().reverse(),
      ...Object.values(s.monthArchives || {}).map((a) => a.detail),
    ].filter(Boolean),
    seen = new Set(),
    blocks = [];
  for (const r of reports) {
    const identity = r.dataHash || r.importedAt;
    if (identity && seen.has(identity)) continue;
    seen.add(identity);
    const values = indexedShopSales(r).get(normalizeId(id))||[];
    if (values.length)
      blocks.push(
        "<details><summary>Продажи SKU · " +
          esc(r.period) +
          " · снимок " +
          esc(r.dataAsOf || r.importedAt?.slice(0, 10)) +
          "</summary>" +
          values
            .slice(-100)
            .map(
              (x) =>
                "<p>" +
                esc(x.date) +
                " · " +
                esc(x.sku) +
                " · " +
                fmt(x.value) +
                " " +
                esc(x.unit) +
                "</p>",
            )
            .join("") +
          "</details>",
      );
  }
  return blocks.length
    ? blocks.join("")
    : "<p>Количественная история продаж по этой точке отсутствует. Monolit без подтверждённой связи не приписывается клиенту.</p>";
}

function renameOutlet(id) {
  const c=s.clients.find(x=>x.localId===id),a=$('outletName').value.trim(),b=$('outletAddress').value.trim();
  if(!c||!a)return;
  const aliases=currentOutletIndex?.alias;
  const key=outletAddressKey(a,b);
  if(aliases?.has(key)&&aliases.get(key)!==c)return alert('Название и адрес уже связаны с другой точкой');
  const update=r=>{
    const row=typeof r==='string'?{name:r}:r;
    return linkedOutlet(row)===c?{...row,name:a,address:b,localId:id}:r;
  };
  const weekRoute=Object.fromEntries(Object.entries(s.weekRoute||{}).map(([day,rows])=>[day,rows.map(update)]));
  const today=new Date().toLocaleDateString('sv-SE');
  const routes=Object.fromEntries(Object.entries(s.routes||{}).map(([day,rows])=>[day,day<today?rows:rows.map(update)]));
  if(commitState({...s,clients:s.clients.map(x=>x===c?{...c,a,b}:x),weekRoute,routes}))render();
}

function saveClientIds(key) {
  const clients = structuredClone(s.clients),
    c = clients.find((x) => routeKey({ name: x.a, address: x.b }) === key);
  if (!c) return alert("Добавьте точку в клиентскую базу");
  c.monolitId = $("cardMonoId").value.trim();
  c.kpiId = $("cardKpiId").value.trim();
  c.idsConfirmedAt = new Date().toISOString();
  if (
    commitState({
      ...s,
      clients,
      fitLinks: {
        ...s.fitLinks,
        [routeNorm(c.a, true) + "|" + routeNorm(c.b, true)]: c.kpiId,
      },
    })
  )
    render();
}

function saveClientPromise(key) {
  if (
    commitState({
      ...s,
      clientProfiles: {
        ...s.clientProfiles,
        [key]: { ...s.clientProfiles?.[key], promise: $("cardPromise").value },
      },
    })
  )
    render();
}
